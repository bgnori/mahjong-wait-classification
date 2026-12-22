"""Probe quiz feasibility using only the published class representatives."""

import argparse
from itertools import groupby, permutations, product
import json
from pathlib import Path
from random import Random
import re

import irreducible_wait_classifier as classifier

SUITS = "mpsz"
LIMIT = 20
BOUNDARIES = (950, 990, 999)
DATA = Path(__file__).resolve().parents[1] / "web/frequency/data.js"


def tiles(text: str) -> tuple[int, ...]:
    groups = re.findall(r"([0-9]+)([mpsz])", text)
    if not groups or "".join(digits + suit for digits, suit in groups) != text:
        raise ValueError(f"invalid tile notation: {text}")
    return tuple(sorted(SUITS.index(suit) * 9 + (int(digit) or 5) - 1
                        for digits, suit in groups for digit in digits))


def notation(hand):
    groups = []
    for suit, group in groupby(sorted(hand), key=lambda tile: tile // 9):
        groups.append("".join(str(tile % 9 + 1) for tile in group) + SUITS[suit])
    return "".join(groups)


def variants(hand, waits, translate):
    used = set(hand) | set(waits)
    numbered = [(suit, sorted(tile % 9 for tile in used if tile // 9 == suit))
                for suit in range(3)]
    numbered = [(suit, ranks) for suit, ranks in numbered if ranks]
    honors = sorted(tile for tile in used if tile >= 27)
    rank_choices = []
    for _, ranks in numbered:
        choices = set()
        for direction in (1, -1):
            signed = [direction * rank for rank in ranks]
            offsets = (range(-min(signed), 9 - max(signed)) if translate
                       else (0 if direction == 1 else 8,))
            choices.update(tuple(rank + offset for rank in signed) for offset in offsets)
        rank_choices.append(sorted(choices))
    for suits in permutations(range(3), len(numbered)):
        for ranks in product(*rank_choices):
            mapping = {source * 9 + rank: dest * 9 + new_rank
                       for (source, old_ranks), dest, new_ranks in zip(numbered, suits, ranks)
                       for rank, new_rank in zip(old_ranks, new_ranks)}
            for dest_honors in permutations(range(27, 34), len(honors)):
                mapping.update(zip(honors, dest_honors))
                yield tuple(sorted(mapping[tile] for tile in hand)), {mapping[tile] for tile in waits}


def matches(hand, waits, key):
    counts = tuple(hand.count(tile) for tile in range(34))
    codes, cores = classifier._analyze_counts(counts)
    if codes != key[0] or {tile for tile, _ in cores} != waits:
        return False
    if any(classifier._analyze_counts(rest)[1] == cores
           for rest in classifier._mentsu_reductions(counts)):
        return False
    ids = [tile * 4 + copy for tile, count in enumerate(counts) for copy in range(count)]
    result = classifier.classify_irreducible_wait(ids)
    return (result.wait_decomposition_codes, result.pathology_profile.value,
            result.classification_id) == key


def question_pool(row):
    hand = tiles(row["hand"])
    waits = set(tiles(row["waits"]))
    key = tuple(row["codes"]), row["profile"], row["id"]
    if not matches(hand, waits, key):
        raise ValueError(f"representative failed validation: {row}")
    pool = {}
    seen = set()
    symmetry_count = 0
    for translate in (False, True):
        for variant, answer in variants(hand, waits, translate):
            candidate = variant, tuple(sorted(answer))
            if candidate in seen:
                continue
            seen.add(candidate)
            if matches(variant, answer, key):
                pool[variant] = answer
                if len(pool) == LIMIT:
                    return pool, symmetry_count if translate else LIMIT
        if not translate:
            symmetry_count = len(pool)
    return pool, symmetry_count


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reserve", type=Path, help="write the verified Pages quiz reserve")
    args = parser.parse_args()
    rows = [json.loads(line.strip().rstrip(",")) for line in DATA.read_text().splitlines()
            if line.lstrip().startswith('{"rank":')]
    total = sum(row["count"] for row in rows)
    if not total:
        raise ValueError(f"no frequency rows found in {DATA}")
    rng = Random(20261222)
    bands = {}
    cumulative = 0
    start = 1
    remaining = list(BOUNDARIES)
    for _, tied_rows in groupby(rows, key=lambda row: row["count"]):
        for row in tied_rows:
            pool, symmetries = question_pool(row)
            bands.setdefault(start, []).append((row, pool, symmetries))
            cumulative += row["count"]
        end = row["rankHigh"]
        crossed = [boundary for boundary in remaining if cumulative * 1000 > total * boundary]
        if crossed:
            remaining = remaining[len(crossed):]
            start = end + 1
    if not args.reserve:
        print("ranks classes symmetry>=20 with-shifts>=20 minimum capped-total random-draws")
    for start, band in bands.items():
        counts = [len(pool) for _, pool, _ in band]
        # Simulate the worst case for a band: all 20 questions come from it.
        end = band[-1][0]["rankHigh"]
        if sum(counts) < LIMIT:
            raise ValueError(f"not enough questions in ranks {start}-{end}")
        eligible = [list(pool) for _, pool, _ in band]
        drawn = set()
        for _ in range(LIMIT):
            pool = rng.choice(eligible)
            hand = pool.pop(rng.randrange(len(pool)))
            if hand in drawn:
                raise ValueError(f"duplicate question in ranks {start}-{band[-1][0]['rankHigh']}")
            drawn.add(hand)
            if not pool:
                eligible.remove(pool)
        if not args.reserve:
            print(f"{start}-{end} {len(band)} "
                  f"{sum(symmetries == LIMIT for _, _, symmetries in band)} "
                  f"{counts.count(LIMIT)} {min(counts)} {sum(counts)} {len(drawn)}")
            for row, pool, _ in band:
                if len(pool) < LIMIT:
                    print(f"  class {row['id']} {row['profile']}: {row['hand']} -> {len(pool)}")
    if args.reserve:
        reserve = {f"{row['id']}:{row['profile']}": [[notation(hand), sorted(waits)]
                                                   for hand, waits in pool.items()]
                   for band in bands.values() for row, pool, _ in band}
        args.reserve.write_text("globalThis.WaitQuizReserve = "
                                + json.dumps(reserve, separators=(",", ":")) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    main()
