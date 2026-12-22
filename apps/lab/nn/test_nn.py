"""Tests of the Python side, on made-up shards: python -m unittest discover -s nn"""

import json
import os
import signal
import subprocess
import sys
import tempfile
import time
import unittest

import numpy as np
import torch

import common

HERE = os.path.dirname(os.path.abspath(__file__))
LAYOUT = {
    "encoding": 1, "inputs": 440, "bits": 430,
    "scalars": [{"name": "s%d" % i, "scale": s} for i, s in enumerate([4, 4, 7, 7, 40, 40, 10, 10, 10, 10])],
    "record": {"bytes": 76, "bitBytes": 54, "target": 64, "deck": 68, "ply": 72},
}
RECORDS = 39
# Four players: other sizes, 13 blocks of cards instead of 8.
LAYOUT4 = {
    "encoding": 2, "players": 4, "inputs": 754, "bits": 740, "locations": 13,
    "scalars": [{"name": "s%d" % i, "scale": s} for i, s in enumerate([4] * 4 + [13] * 4 + [7, 7, 40, 40, 10, 10])],
    "record": {"bytes": 120, "bitBytes": 93, "target": 108, "deck": 112, "ply": 116},
}


def fake_dataset(folder, games=600, per_shard=100, seed=0, layout=LAYOUT):
    """Random inputs with target "both of two inputs" plus noise.

    The best linear model keeps an error of 0.25 (4 times 1/16) above the 0.01 of noise; a network can remove it.
    """
    os.makedirs(folder)
    rng = np.random.default_rng(seed)
    shards = games // per_shard
    rec, nbits, nscalars = layout["record"], layout["bits"], len(layout["scalars"])
    a, b = nbits - 5, nbits - 4  # not card inputs: the suit shuffle leaves them alone
    for i in range(shards):
        n = per_shard * RECORDS
        rows = np.zeros((n, rec["bytes"]), dtype=np.uint8)
        bits = rng.integers(0, 2, (n, 8 * rec["bitBytes"]), dtype=np.uint8)
        bits[:, nbits:] = 0
        rows[:, : rec["bitBytes"]] = np.packbits(bits, axis=1, bitorder="little")
        rows[:, rec["bitBytes"] : rec["bitBytes"] + nscalars] = rng.integers(0, 5, (n, nscalars))
        rows[:, rec["target"] : rec["target"] + 4] = (2.0 * (bits[:, a] & bits[:, b]) + rng.normal(0, 0.1, n)).astype("<f4").reshape(-1, 1).view(np.uint8)
        decks = np.repeat(rng.integers(0, 2**32, per_shard, dtype=np.uint32), RECORDS)
        rows[:, rec["deck"] : rec["deck"] + 4] = decks.astype("<u4").reshape(-1, 1).view(np.uint8)
        rows[:, rec["ply"]] = np.tile(np.arange(1, RECORDS + 1), per_shard)
        rows.tofile(os.path.join(folder, "shard-%06d.bin" % i))
    manifest = dict(layout, format=common.SHARD_FORMAT, commit="test", rules="khasino", ruleFlags={}, bots=[], eps=0.1, seed=seed,
                    gamesPerShard=per_shard, recordsPerGame=RECORDS, shards=shards)
    with open(os.path.join(folder, "manifest.json"), "w") as f:
        json.dump(manifest, f)


def command(data, out, *more):
    return [sys.executable, os.path.join(HERE, "train.py"), "--data", data, "--out", out, "--device", "cpu", "--threads", "1",
            "--hidden", "32,16", "--batch", "256", "--eval-steps", "50", "--ckpt-seconds", "0.2", *more]


class Tests(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.dir = t.name
        self.data = os.path.join(t.name, "data")
        fake_dataset(self.data)

    def test_decoding(self):
        layout, _, shards = common.load_dataset([self.data])
        rows = torch.from_numpy(shards[0].data[:50].copy())
        x = common.Decoder(layout, "cpu").inputs(rows).numpy()
        for r in range(50):
            for i in range(430):
                self.assertEqual(x[r, i], (int(rows[r, i // 8]) >> (i % 8)) & 1)
            for k, s in enumerate(LAYOUT["scalars"]):
                self.assertAlmostEqual(x[r, 430 + k], int(rows[r, 54 + k]) / s["scale"], places=6)
        y = common.Decoder(layout, "cpu").targets(rows).numpy()
        np.testing.assert_array_equal(y, common.field(shards[0].data[:50], 64, "<f4"))

    def test_split_is_by_game(self):
        _, _, shards = common.load_dataset([self.data])
        decks = np.concatenate([s.decks for s in shards])
        h = common.split_of(decks)
        for d in np.unique(decks):
            self.assertEqual(len(np.unique(h[decks == d])), 1)
        big = common.split_of(np.arange(100000, dtype=np.uint32))
        self.assertAlmostEqual(np.mean(big < 5), 0.05, delta=0.005)

    def test_suit_shuffle(self):
        gen = torch.Generator().manual_seed(3)
        order = common.suit_shuffle(440, gen).numpy()
        self.assertEqual(sorted(order), list(range(440)))
        for i in range(440):
            loc, card = divmod(i, 40)
            if i >= 320 or card < 10 or card == 29:  # tops and the rest, spades, 10 of diamonds
                self.assertEqual(order[i], i)
            else:
                self.assertEqual((order[i] // 40, order[i] % 10), (loc, card % 10))
                self.assertGreaterEqual(order[i] % 40, 10)
        self.assertTrue((order != np.arange(440)).any())

    def test_suit_shuffle_covers_every_block_of_four_players(self):
        order = common.suit_shuffle(754, torch.Generator().manual_seed(3), 13).numpy()
        self.assertEqual(sorted(order), list(range(754)))
        np.testing.assert_array_equal(order[520:], np.arange(520, 754))
        for loc in range(13):
            np.testing.assert_array_equal(order[loc * 40 : loc * 40 + 40] - loc * 40, order[:40])
        self.assertTrue((order[:40] != np.arange(40)).any())

    def test_four_players_train_and_export(self):
        data, out = os.path.join(self.dir, "data4"), os.path.join(self.dir, "out4")
        fake_dataset(data, layout=LAYOUT4)
        subprocess.run(command(data, out, "--epochs", "6", "--lr", "0.005", "--players", "4"), check=True, stdout=subprocess.DEVNULL)
        with open(os.path.join(out, "net.json")) as f:
            m = json.load(f)
        self.assertEqual((m["players"], m["rules"], m["encoding"], m["sizes"]), (4, "khasino", 2, [754, 32, 16, 1]))
        self.assertGreater(m["training"]["metrics"]["test"]["linear_minus_net_mse"][1], 0.15)

    def test_number_of_players(self):
        other = os.path.join(self.dir, "data4")
        fake_dataset(other, games=100, layout=LAYOUT4)
        # Two-player data written before "players" existed.
        self.assertEqual(common.load_dataset([self.data])[0]["players"], 2)
        no = os.path.join(self.dir, "no")
        for refused in (command(self.data, no, "--players", "3"), command(other, no, "--players", "3"),
                        command(self.data, no, "--data", self.data, other)):
            r = subprocess.run(refused, capture_output=True, text=True)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("players", r.stderr)

    def test_incomplete_dataset_is_refused(self):
        with open(os.path.join(self.data, "shard-000003.bin"), "r+b") as f:
            f.truncate(760)
        with self.assertRaises(SystemExit):
            common.load_dataset([self.data])

    def test_more_shards_than_open_files(self):
        many = os.path.join(self.dir, "many")
        fake_dataset(many, games=600, per_shard=4)
        out = os.path.join(self.dir, "out-many")
        limited = ["sh", "-c", 'ulimit -n 100 && exec "$@"', "sh"]
        subprocess.run(limited + command(many, out, "--epochs", "1"), check=True, stdout=subprocess.DEVNULL)

    def test_large_seed(self):
        out = os.path.join(self.dir, "out-seed")
        subprocess.run(command(self.data, out, "--epochs", "1", "--seed", str(2**32 - 1)), check=True, stdout=subprocess.DEVNULL)

    def test_learns_more_than_the_linear_model(self):
        out = os.path.join(self.dir, "out")
        subprocess.run(command(self.data, out, "--epochs", "6", "--lr", "0.005", "--no-augment"), check=True, stdout=subprocess.DEVNULL)
        with open(os.path.join(out, "metrics.json")) as f:
            t = json.load(f)["test"]
        self.assertAlmostEqual(t["models"]["linear"]["mse"][0], 0.26, delta=0.03)
        self.assertGreater(t["linear_minus_net_mse"][1], 0.15)

    def test_kill_and_resume_gives_the_same_network(self):
        # Small buffers, so that the resume also lands in the middle of a streamed epoch.
        more = ["--epochs", "16", "--buffer-mb", "1"]
        whole, cut = os.path.join(self.dir, "whole"), os.path.join(self.dir, "cut")
        subprocess.run(command(self.data, whole, *more), check=True, stdout=subprocess.DEVNULL)
        kills = 0
        for sig in (signal.SIGKILL, signal.SIGTERM, signal.SIGKILL):
            p = subprocess.Popen(command(self.data, cut, *more), stdout=subprocess.PIPE, text=True)
            for line in p.stdout:
                if line.startswith("step"):
                    time.sleep(0.3)
                    p.send_signal(sig)
                    break
            p.stdout.read()
            p.stdout.close()
            kills += p.wait() != 0
        self.assertGreaterEqual(kills, 2)
        r = subprocess.run(command(self.data, cut, *more), check=True, stdout=subprocess.PIPE, text=True)
        self.assertIn("resumed at step", r.stdout)
        for name in ("net.bin", "linear.bin"):
            with open(os.path.join(whole, name), "rb") as a, open(os.path.join(cut, name), "rb") as b:
                self.assertEqual(a.read(), b.read())


if __name__ == "__main__":
    unittest.main()
