#!/usr/bin/env python3
"""Rebuild the small network used by the TypeScript tests (only after a change of the encoding).

    ./kassino generate --out /tmp/fixture --games 4 --shard-games 1
    python nn/make_fixture.py /tmp/fixture test/fixtures/tiny-net

With --players 3 (or 4) on the first command, the output is tiny-net-3 (or tiny-net-4).
"""

import sys

import torch

from common import ValueNet, export_net, load_dataset

layout, _, shards = load_dataset([sys.argv[1]])
torch.manual_seed(1)
rows = torch.cat([torch.from_numpy(s.data.copy()) for s in shards])[::5]
print(export_net(ValueNet([layout["inputs"], 16, 8, 1]), layout, sys.argv[2], rows, {"note": "random weights, for tests only"}), len(rows))
