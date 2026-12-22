"""Shards, input decoding, network and export, shared by train.py and the tests.

Works with Python 3.10+, torch 2.9.1 and numpy 1.26 or 2.x.
"""

import base64
import hashlib
import json
import os

import numpy as np
import torch
from torch import nn

SHARD_FORMAT = "kassino-shards-1"
NET_FORMAT = "kassino-net-1"
LOCATIONS = 8  # blocks of 40 card inputs at the start of the two-player encoding


def write_atomic(path, data):
    """Whole file or nothing: a kill never leaves a truncated file under the final name."""
    tmp = "%s.%d.tmp" % (path, os.getpid())
    with open(tmp, "wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


# ------------------------------------------------------------------ data


class Shard:
    """One shard file and the rows of each split."""

    def __init__(self, path, layout):
        self.path = path
        rec = layout["record"]
        size = os.path.getsize(path)
        if size == 0 or size % rec["bytes"]:
            raise SystemExit("%s: size %d is not a multiple of %d" % (path, size, rec["bytes"]))
        self.row_bytes = rec["bytes"]
        # Every position of a game carries its deck seed, so splitting on it splits by game (and two games that
        # share a deck stay together).
        self.decks = field(self.data, rec["deck"], "<u4")

    @property
    def data(self):
        """The records, mapped only while the caller holds them: a kept map is an open file, and a full run has
        more shards than the usual limit of 1,024 open files."""
        return np.memmap(self.path, dtype=np.uint8, mode="r").reshape(-1, self.row_bytes)


def field(rows, offset, dtype):
    width = np.dtype(dtype).itemsize
    return np.ascontiguousarray(rows[:, offset : offset + width]).view(dtype).reshape(-1)


def split_of(decks):
    """0..99 for each row, from a hash of the deck seed: rows of one game always get the same number."""
    h = decks.astype(np.uint64)
    h = (h ^ (h >> np.uint64(16))) * np.uint64(0x45D9F3B) & np.uint64(0xFFFFFFFF)
    h = (h ^ (h >> np.uint64(16))) * np.uint64(0x45D9F3B) & np.uint64(0xFFFFFFFF)
    return ((h ^ (h >> np.uint64(16))) % np.uint64(100)).astype(np.int64)


def load_dataset(dirs):
    """All complete shards of one or more `kassino generate` folders. Returns (layout, manifests, shards)."""
    layout, manifests, shards = None, [], []
    for d in dirs:
        with open(os.path.join(d, "manifest.json"), encoding="utf-8") as f:
            m = json.load(f)
        if m["format"] != SHARD_FORMAT:
            raise SystemExit("%s: unknown format %s" % (d, m["format"]))
        mine = {k: m[k] for k in ("encoding", "inputs", "bits", "scalars", "record", "ruleFlags", "rules")}
        # Missing in the first two-player datasets.
        mine["players"] = m.get("players", 2)
        mine["locations"] = m.get("locations", LOCATIONS)
        if layout is None:
            layout = mine
        elif mine != layout:
            raise SystemExit("%s: encoding, players or rules differ from the first folder" % d)
        expected = m["gamesPerShard"] * m["recordsPerGame"] * m["record"]["bytes"]
        for i in range(m["shards"]):
            path = os.path.join(d, "shard-%06d.bin" % i)
            if not os.path.exists(path) or os.path.getsize(path) != expected:
                raise SystemExit("%s is missing or incomplete: run the generate command again to resume it" % path)
            shards.append(Shard(path, layout))
        manifests.append(m)
    return layout, manifests, shards


class Decoder:
    """Packed records (uint8 tensor) to network inputs, on the tensor's device."""

    def __init__(self, layout, device):
        self.bits = layout["bits"]
        self.bit_bytes = layout["record"]["bitBytes"]
        self.nscalars = len(layout["scalars"])
        self.target = layout["record"]["target"]
        self.shifts = torch.arange(8, dtype=torch.uint8, device=device)
        self.scale = torch.tensor([1.0 / s["scale"] for s in layout["scalars"]], dtype=torch.float32, device=device)

    def inputs(self, rows):
        b = rows[:, : self.bit_bytes].unsqueeze(-1)
        bits = ((b >> self.shifts) & 1).reshape(rows.shape[0], -1)[:, : self.bits].float()
        scalars = rows[:, self.bit_bytes : self.bit_bytes + self.nscalars].float() * self.scale
        return torch.cat([bits, scalars], dim=1)

    def targets(self, rows):
        t = rows[:, self.target : self.target + 4].contiguous()
        return t.view(torch.float32).reshape(-1)


def suit_shuffle(ninputs, gen, locations=LOCATIONS):
    """Input order after swapping plain suits, rank by rank.

    Hearts, diamonds and clubs of a rank are the same card to the rules (the 10 of diamonds aside), so any such
    swap gives another valid position with the same value. Pile tops are already encoded by class.
    """
    order = torch.arange(ninputs)
    card = torch.arange(40)
    for rank in range(10):
        suits = [1, 2, 3] if rank < 9 else [1, 3]
        ids = torch.tensor([s * 10 + rank for s in suits])
        card[ids] = ids[torch.randperm(len(suits), generator=gen)]
    for loc in range(locations):
        order[loc * 40 : loc * 40 + 40] = loc * 40 + card
    return order


# ------------------------------------------------------------------ models


class ValueNet(nn.Module):
    def __init__(self, sizes):
        super().__init__()
        self.sizes = list(sizes)
        self.layers = nn.ModuleList(nn.Linear(a, b) for a, b in zip(sizes[:-1], sizes[1:]))

    def forward(self, x):
        for layer in self.layers[:-1]:
            x = torch.relu(layer(x))
        return self.layers[-1](x).squeeze(-1)


def linear_net(weights):
    """A one-layer ValueNet from solved coefficients (bias last), so the linear model exports like a network."""
    net = ValueNet([len(weights) - 1, 1])
    with torch.no_grad():
        net.layers[0].weight.copy_(weights[:-1].float().reshape(1, -1))
        net.layers[0].bias.copy_(weights[-1:].float())
    return net


# ------------------------------------------------------------------ export


def export_net(net, layout, path, sample, info):
    """Write path.bin (raw little-endian float32) then path.json (manifest).

    Matrices are written one input after the other (the transpose of torch's order), then the biases.
    `sample` is a few packed records; the TypeScript side recomputes their outputs when it loads the network.
    """
    net = net.to("cpu").eval()
    parts = []
    for layer in net.layers:
        parts.append(layer.weight.detach().t().contiguous().numpy().astype("<f4").tobytes())
        parts.append(layer.bias.detach().numpy().astype("<f4").tobytes())
    blob = b"".join(parts)
    with torch.no_grad():
        out = net(Decoder(layout, "cpu").inputs(sample))
    manifest = {
        "format": NET_FORMAT,
        "encoding": layout["encoding"],
        "players": layout["players"],
        "rules": layout["rules"],
        "ruleFlags": layout["ruleFlags"],
        "sizes": net.sizes,
        "activation": "relu",
        "target": "sign(d) + 0.05 d, d = final points minus those of the best other side",
        "sha256": hashlib.sha256(blob).hexdigest(),
        "check": {
            "records": base64.b64encode(sample.numpy().tobytes()).decode("ascii"),
            "outputs": [float(v) for v in out],
        },
        "training": info,
    }
    write_atomic(path + ".bin", blob)
    write_atomic(path + ".json", (json.dumps(manifest, indent=1) + "\n").encode())
    return manifest["sha256"]
