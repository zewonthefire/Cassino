#!/usr/bin/env python3
"""Train the value network on shards written by `./kassino generate`.

    python nn/train.py --data runs/nn/r1/data --out runs/nn/r1/train

Run the same command again after a kill: it resumes from the last checkpoint. The result is OUT/net.json +
OUT/net.bin (network), OUT/linear.json + .bin (least-squares linear model on the same inputs) and OUT/metrics.json.
"""

import argparse
import json
import math
import os
import signal
import sys
import time

import numpy as np
import torch

from common import Decoder, ValueNet, export_net, field, linear_net, load_dataset, split_of, suit_shuffle, write_atomic

stop_requested = False


def generator(seed):
    """torch refuses seeds of 2**64 and more, which a large --seed reaches once mixed with the epoch and batch."""
    return torch.Generator().manual_seed(seed % 2**63)


def on_signal(_sig, _frame):
    global stop_requested
    stop_requested = True


def log(text):
    print(text, flush=True)


def parse_args(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--data", nargs="+", help="folders written by `kassino generate`")
    p.add_argument("--out", help="output folder (checkpoint, exports, metrics)")
    p.add_argument("--players", type=int, choices=(2, 3, 4), help="refuse data for another number of players")
    p.add_argument("--hidden", default="256,256", help="hidden layer sizes")
    p.add_argument("--epochs", type=int, default=10)
    p.add_argument("--batch", type=int, default=4096)
    p.add_argument("--lr", type=float, default=1e-3, help="start of a cosine decay to 1%% of it")
    p.add_argument("--wd", type=float, default=1e-4, help="AdamW weight decay")
    p.add_argument("--no-augment", action="store_true", help="do not shuffle equivalent suits")
    p.add_argument("--val-pct", type=int, default=5, help="%% of games used to pick the best checkpoint")
    p.add_argument("--test-pct", type=int, default=5, help="%% of games used only for the final report")
    p.add_argument("--eval-steps", type=int, default=1000)
    p.add_argument("--ckpt-seconds", type=float, default=60)
    p.add_argument("--buffer-mb", type=int, default=4096, help="records held on the device at once; more data is streamed")
    p.add_argument("--device", default="auto", help="auto, cpu or cuda (an AMD card under ROCm is also called cuda)")
    p.add_argument("--threads", type=int, default=0, help="CPU threads for torch (0 = torch's choice)")
    p.add_argument("--seed", type=int, default=1)
    p.add_argument("--bench", action="store_true", help="only measure training speed on random data, CPU then GPU")
    a = p.parse_args(argv)
    if not a.bench and not (a.data and a.out):
        p.error("--data and --out are required")
    if a.val_pct < 1 or a.test_pct < 1 or a.val_pct + a.test_pct > 90:
        p.error("--val-pct and --test-pct must be at least 1 and leave data to train on")
    a.hidden = [int(x) for x in a.hidden.split(",")]
    return a


def device_name(device):
    if device.type == "cuda":
        return "%s (%.1f GB), torch %s" % (
            torch.cuda.get_device_name(device), torch.cuda.get_device_properties(device).total_memory / 1e9, torch.__version__)
    return "CPU, %d threads, torch %s" % (torch.get_num_threads(), torch.__version__)


def sync(device):
    if device.type == "cuda":
        torch.cuda.synchronize(device)


def bench(args):
    """Training steps on random records, with the real decoding and optimizer."""
    layout = {
        "bits": 430, "scalars": [{"scale": 10}] * 10, "record": {"bitBytes": 54, "target": 64, "bytes": 76},
    }
    devices = [torch.device("cpu")] + ([torch.device("cuda")] if torch.cuda.is_available() else [])
    if len(devices) == 1:
        log("no GPU visible to torch")
    for device in devices:
        for batch in (args.batch, args.batch * 4):
            torch.manual_seed(0)
            rows = torch.randint(0, 11, (batch, 76), dtype=torch.uint8, device=device)
            target = torch.rand(batch, device=device)
            net = ValueNet([440] + args.hidden + [1]).to(device)
            opt = torch.optim.AdamW(net.parameters(), lr=1e-3)
            dec = Decoder(layout, device)
            n, t0 = 0, 0.0
            for i in range(10**9):
                if i == 5:  # warm-up done
                    sync(device)
                    t0 = time.perf_counter()
                    n = 0
                loss = torch.mean((net(dec.inputs(rows)) - target) ** 2)
                opt.zero_grad(set_to_none=True)
                loss.backward()
                opt.step()
                n += batch
                if i >= 30 and i % 10 == 0:
                    sync(device)
                    if time.perf_counter() - t0 > 3:
                        break
            log("%-60s batch %6d: %8.0f k positions/s" % (device_name(device), batch, n / (time.perf_counter() - t0) / 1e3))


class Data:
    """Training rows in shuffled buffers; validation and test rows kept whole."""

    def __init__(self, args, device):
        self.layout, self.manifests, self.shards = load_dataset(args.data)
        if args.players and args.players != self.layout["players"]:
            raise SystemExit("the data is for %d players, not %d" % (self.layout["players"], args.players))
        self.args, self.device = args, device
        self.train_rows, val, test, decks = [], [], [], {"train": 0, "val": 0, "test": 0}
        for s in self.shards:
            h = split_of(s.decks)
            is_val = h < args.val_pct
            is_test = (h >= args.val_pct) & (h < args.val_pct + args.test_pct)
            is_train = ~(is_val | is_test)
            self.train_rows.append(np.flatnonzero(is_train))
            val.append(np.asarray(s.data[is_val]))
            test.append(np.asarray(s.data[is_test]))
            for k, mask in (("train", is_train), ("val", is_val), ("test", is_test)):
                decks[k] += len(np.unique(s.decks[mask]))
        self.val, self.test, self.games = np.concatenate(val), np.concatenate(test), decks
        self.ntrain = sum(len(r) for r in self.train_rows)
        if min(self.ntrain, len(self.val), len(self.test)) == 0:
            raise SystemExit("not enough games to fill the train, validation and test splits")
        width = self.layout["record"]["bytes"]
        # Consecutive shards (after shuffling) that fit in one buffer.
        biggest = max(len(r) for r in self.train_rows)
        self.per_buffer = max(1, args.buffer_mb * 1_000_000 // (biggest * width))
        self.cache = None

    def buffers(self, epoch):
        """Shard numbers of each buffer in this epoch."""
        n = len(self.shards)
        if n <= self.per_buffer:
            return [list(range(n))]
        g = generator(self.args.seed * 1_000_003 + epoch)
        order = torch.randperm(n, generator=g).tolist()
        return [order[i : i + self.per_buffer] for i in range(0, n, self.per_buffer)]

    def load(self, ids):
        """Training rows of these shards on the device (kept there when everything fits at once)."""
        if self.cache is not None:
            return self.cache
        rows = np.concatenate([self.shards[i].data[self.train_rows[i]] for i in ids])
        t = torch.from_numpy(rows).to(self.device)
        if len(ids) == len(self.shards):
            self.cache = t
        return t


def fit_linear(data, dec, device, args):
    """Exact least squares on all the training rows (tiny ridge: one-hot groups are collinear)."""
    n = data.layout["inputs"] + 1
    xtx = torch.zeros(n, n, dtype=torch.float64)
    xty = torch.zeros(n, dtype=torch.float64)
    for ids in data.buffers(0):
        rows = data.load(ids)
        for i in range(0, len(rows), 65536):
            r = rows[i : i + 65536]
            x = dec.inputs(r)
            x = torch.cat([x, torch.ones(len(r), 1, device=device)], dim=1)
            xtx += (x.t() @ x).double().cpu()
            xty += (x.t() @ dec.targets(r)).double().cpu()
    return torch.linalg.solve(xtx + torch.eye(n, dtype=torch.float64), xty)


@torch.no_grad()
def predict(net, dec, rows, device):
    out = []
    for i in range(0, len(rows), 65536):
        r = torch.from_numpy(rows[i : i + 65536]).to(device)
        out.append(net(dec.inputs(r)).float().cpu())
    return torch.cat(out).double().numpy()


def mean_ci(per_game):
    half = 1.96 * per_game.std(ddof=1) / math.sqrt(len(per_game)) if len(per_game) > 1 else float("inf")
    return [float(per_game.mean()), float(per_game.mean() - half), float(per_game.mean() + half)]


def report(data, preds, train_mean):
    """Test errors. Positions of one game share their result, so intervals are over games, not positions."""
    rec = data.layout["record"]
    y = field(data.test, rec["target"], "<f4").astype(np.float64)
    ply = data.test[:, rec["ply"]]
    _, game = np.unique(field(data.test, rec["deck"], "<u4"), return_inverse=True)
    game = game.reshape(-1)
    count = np.bincount(game)

    def per_game(values):
        return np.bincount(game, weights=values) / count

    preds = dict(preds, constant=np.full(len(y), train_mean))
    out = {"games": int(len(count)), "positions": int(len(y)), "models": {}, "by_ply": []}
    for name, p in preds.items():
        out["models"][name] = {
            "mse": mean_ci(per_game((p - y) ** 2)),
            "sign_accuracy": mean_ci(per_game((np.sign(p) == np.sign(y)).astype(np.float64))),
        }
    out["linear_minus_net_mse"] = mean_ci(per_game((preds["linear"] - y) ** 2 - (preds["net"] - y) ** 2))
    for lo, hi in ((1, 10), (11, 20), (21, 30), (31, 39)):
        m = (ply >= lo) & (ply <= hi)
        out["by_ply"].append({"plies": [lo, hi], **{k: float(np.mean((p[m] - y[m]) ** 2)) for k, p in preds.items()}})
    return out


def save_checkpoint(path, state):
    tmp = "%s.%d.tmp" % (path, os.getpid())
    with open(tmp, "wb") as f:
        torch.save(state, f)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def train(args):
    device = torch.device(("cuda" if torch.cuda.is_available() else "cpu") if args.device == "auto" else args.device)
    os.makedirs(args.out, exist_ok=True)
    log("device: " + device_name(device))
    data = Data(args, device)
    dec = Decoder(data.layout, device)
    log("%d players, rules %s, %d inputs" % (data.layout["players"], data.layout["rules"], data.layout["inputs"]))
    log("games: %d train, %d validation, %d test; %d training positions; shards per buffer: %d of %d" % (
        data.games["train"], data.games["val"], data.games["test"], data.ntrain, min(data.per_buffer, len(data.shards)), len(data.shards)))

    # Everything the result depends on; a checkpoint made with other settings is refused.
    config = {k: getattr(args, k) for k in ("hidden", "epochs", "batch", "lr", "wd", "no_augment", "val_pct", "test_pct", "eval_steps", "buffer_mb", "seed")}
    config["data"] = [{k: m[k] for k in ("commit", "rules", "bots", "eps", "seed", "gamesPerShard", "shards", "encoding")} for m in data.manifests]
    config["players"] = data.layout["players"]
    config = json.loads(json.dumps(config))

    val_x = torch.from_numpy(data.val).to(device)
    val_y = dec.targets(val_x)

    @torch.no_grad()
    def val_mse(model):
        total = 0.0
        for i in range(0, len(val_x), 65536):
            total += torch.sum((model(dec.inputs(val_x[i : i + 65536])) - val_y[i : i + 65536]) ** 2).item()
        return total / len(val_x)

    torch.manual_seed(args.seed % 2**63)
    net = ValueNet([data.layout["inputs"]] + args.hidden + [1]).to(device)
    opt = torch.optim.AdamW(net.parameters(), lr=args.lr, weight_decay=args.wd)
    gen = generator(args.seed)  # suit shuffles
    pos = {"epoch": 0, "buffer": 0, "batch": 0, "rows": 0}  # next batch to train on, and rows used so far
    step, best, best_model, linear, done, trained_s = 0, float("inf"), None, None, False, 0.0

    path = os.path.join(args.out, "checkpoint.pt")
    if os.path.exists(path):
        c = torch.load(path, map_location=device, weights_only=True)
        if json.loads(c["config"]) != config:
            raise SystemExit("%s was made with other settings or data: use another --out" % path)
        net.load_state_dict(c["model"])
        opt.load_state_dict(c["optimizer"])
        step, best, best_model, linear, pos, done, trained_s = (c[k] for k in ("step", "best", "best_model", "linear", "pos", "done", "trained_s"))
        linear = linear.cpu()
        gen.set_state(c["rng"]["suits"].cpu())
        torch.set_rng_state(c["rng"]["cpu"].cpu())
        if device.type == "cuda" and c["rng"]["cuda"] is not None:
            torch.cuda.set_rng_state(c["rng"]["cuda"].cpu(), device)
        log("resumed at step %d (%.2f of %d epochs)%s" % (step, pos["rows"] / data.ntrain, args.epochs, ", already trained" if done else ""))

    def save():
        save_checkpoint(path, {
            "config": json.dumps(config), "model": net.state_dict(), "optimizer": opt.state_dict(),
            "step": step, "best": best, "best_model": best_model, "linear": linear, "pos": pos, "done": done, "trained_s": trained_s,
            "rng": {"suits": gen.get_state(), "cpu": torch.get_rng_state(),
                    "cuda": torch.cuda.get_rng_state(device) if device.type == "cuda" else None},
        })

    if linear is None:
        t0 = time.perf_counter()
        linear = fit_linear(data, dec, device, args)
        log("linear model fitted in %.1f s, validation MSE %.4f" % (time.perf_counter() - t0, val_mse(linear_net(linear).to(device))))
        save()

    signal.signal(signal.SIGINT, on_signal)
    signal.signal(signal.SIGTERM, on_signal)
    total_rows = data.ntrain * args.epochs
    last_save = last_log = time.perf_counter()
    since = 0

    def evaluate():
        nonlocal best, best_model
        v = val_mse(net)
        if v < best:
            best = v
            best_model = {k: t.detach().clone() for k, t in net.state_dict().items()}
        return v

    while pos["epoch"] < args.epochs and not done:
        epoch = pos["epoch"]
        buffers = data.buffers(epoch)
        for b in range(pos["buffer"], len(buffers)):
            rows = data.load(buffers[b])
            g = generator((args.seed * 1_000_003 + epoch) * 10_007 + b + 1)
            order = torch.randperm(len(rows), generator=g).to(device)
            batches = math.ceil(len(rows) / args.batch)
            for k in range(pos["batch"], batches):
                t0 = time.perf_counter()
                idx = order[k * args.batch : (k + 1) * args.batch]
                r = rows[idx]
                x = dec.inputs(r)
                if not args.no_augment:
                    x = x[:, suit_shuffle(x.shape[1], gen, data.layout["locations"]).to(device)]
                frac = pos["rows"] / total_rows
                for group in opt.param_groups:
                    group["lr"] = args.lr * (0.01 + 0.99 * 0.5 * (1 + math.cos(math.pi * frac)))
                loss = torch.mean((net(x) - dec.targets(r)) ** 2)
                opt.zero_grad(set_to_none=True)
                loss.backward()
                opt.step()
                step += 1
                since += len(idx)
                pos = {"epoch": epoch, "buffer": b, "batch": k + 1, "rows": pos["rows"] + len(idx)}
                if step % args.eval_steps == 0:
                    sync(device)
                    trained_s += time.perf_counter() - t0
                    v = evaluate()
                    now = time.perf_counter()
                    log("step %6d  epoch %5.2f  train MSE %.4f  validation MSE %.4f  best %.4f  %.0f k positions/s" % (
                        step, pos["rows"] / data.ntrain, loss.item(), v, best, since / (now - last_log) / 1e3))
                    since, last_log = 0, now
                else:
                    trained_s += time.perf_counter() - t0
                if stop_requested or time.perf_counter() - last_save > args.ckpt_seconds:
                    save()
                    last_save = time.perf_counter()
                if stop_requested:
                    log("stopped at step %d, checkpoint saved: run the same command to resume" % step)
                    return 130
            pos = {**pos, "buffer": b + 1, "batch": 0}
        pos = {**pos, "epoch": epoch + 1, "buffer": 0}

    if not done:
        evaluate()
        if best_model is None:
            raise SystemExit("training diverged (validation error is not a number): lower --lr")
        done = True
        save()
    log("training: %d steps, %.0f s, %.0f k positions/s on average (%s)" % (step, trained_s, pos["rows"] / max(trained_s, 1e-9) / 1e3, device.type))

    net.load_state_dict(best_model)
    lin = linear_net(linear).to(device)
    train_mean = float(np.average([field(s.data, data.layout["record"]["target"], "<f4")[r].mean() for s, r in zip(data.shards, data.train_rows)],
                                  weights=[len(r) for r in data.train_rows]))
    preds = {"linear": predict(lin, dec, data.test, device), "net": predict(net, dec, data.test, device)}
    metrics = {"steps": step, "best_validation_mse": best, "device": device_name(device), "train_games": data.games["train"],
               "train_positions": data.ntrain, "seconds": trained_s, "test": report(data, preds, train_mean)}
    sample = torch.from_numpy(data.test[np.linspace(0, len(data.test) - 1, 16).astype(np.int64)].copy())
    info = {"config": config, "metrics": metrics}
    export_net(lin, data.layout, os.path.join(args.out, "linear"), sample, info)
    export_net(net, data.layout, os.path.join(args.out, "net"), sample, info)
    write_atomic(os.path.join(args.out, "metrics.json"), (json.dumps(metrics, indent=1) + "\n").encode())

    t = metrics["test"]
    log("test: %d games never used for training or for choosing the checkpoint" % t["games"])
    for name, m in t["models"].items():
        log("  %-8s MSE %.4f [%.4f, %.4f]   right side %.1f %%" % ((name,) + tuple(m["mse"]) + (100 * m["sign_accuracy"][0],)))
    d = t["linear_minus_net_mse"]
    verdict = "the network beats the linear model" if d[1] > 0 else "the linear model beats the network" if d[2] < 0 else "no measurable difference"
    log("  linear MSE - network MSE: %+.4f [%+.4f, %+.4f] (95 %% CI over games): %s" % (d[0], d[1], d[2], verdict))
    for row in t["by_ply"]:
        log("  plies %2d-%2d: network %.4f, linear %.4f, constant %.4f" % (row["plies"][0], row["plies"][1], row["net"], row["linear"], row["constant"]))
    log("exported %s" % os.path.join(args.out, "net.json"))
    return 0


def main():
    args = parse_args()
    if args.threads:
        torch.set_num_threads(args.threads)
    if args.bench:
        bench(args)
        return 0
    return train(args)


if __name__ == "__main__":
    sys.exit(main())
