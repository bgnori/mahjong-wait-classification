// Browser/Node port of examples/irreducible_wait_classifier.py.
// Works as a classic <script> (global `WaitClassifier`) and via require().
// Tiles are counted per type: 0-8 = 1-9m, 9-17 = 1-9p, 18-26 = 1-9s, 27-33 = 1-7z.
(function (root, factory) {
  const table = typeof module === "object" && module.exports
    ? require("./classification-table.js")
    : root.WaitClassificationTable;
  const api = factory(table);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WaitClassifier = api;
})(typeof self !== "undefined" ? self : this, function (TABLE) {
  "use strict";

  class WaitClassificationError extends Error {}
  class InvalidHandError extends WaitClassificationError {}
  class NotTenpaiError extends WaitClassificationError {}
  class UnknownIrreducibleClassificationError extends WaitClassificationError {}
  class AmbiguousReductionError extends WaitClassificationError {}

  const SIZES = [1, 4, 7, 10, 13];
  const INPUT_SIZES = [...SIZES, 14];
  const PAIR = 0, SEQUENCE = 1, TRIPLET = 2;
  const TANKI = 2, TOITSU = 3, RYANMEN = 5, KANCHAN = 7, PENCHAN = 11, SHUNTSU = 13, KOUTSU = 17;

  const lookup = {};
  for (const [size, lists] of Object.entries(TABLE.codeLists)) {
    lookup[size] = new Map(lists.map((codes, i) => [codes.join(","), i]));
  }

  function parseHand(text) {
    return parseCounts(text, SIZES);
  }

  function parseCounts(text, sizes) {
    const counts = new Array(34).fill(0);
    const base = { m: 0, p: 9, s: 18, z: 27 };
    const normalized = text.replace(/\s+/g, "");
    if (!/^([0-9]+[mpsz])+$/.test(normalized)) {
      throw new InvalidHandError("牌姿は 1223m111z のように入力してください");
    }
    for (const [, digits, suit] of normalized.matchAll(/([0-9]+)([mpsz])/g)) {
      for (const d of digits) {
        const rank = d === "0" ? 5 : Number(d);
        if (rank < 1 || rank > (suit === "z" ? 7 : 9)) {
          throw new InvalidHandError(`存在しない牌です: ${d}${suit}`);
        }
        counts[base[suit] + rank - 1]++;
      }
    }
    return validate(counts, sizes);
  }

  function validate(counts, sizes = SIZES) {
    const total = counts.reduce((a, b) => a + b, 0);
    if (!sizes.includes(total)) {
      throw new InvalidHandError(`牌数は ${sizes.join(", ")} のいずれかにしてください (現在 ${total} 枚)`);
    }
    if (counts.some((c) => c > 4)) throw new InvalidHandError("同じ牌は 4 枚までです");
    return counts;
  }

  const key = (counts) => counts.join(",");
  const memo = (fn) => {
    const cache = new Map();
    return (counts) => {
      const k = key(counts);
      if (!cache.has(k)) cache.set(k, fn(counts));
      return cache.get(k);
    };
  };

  const meldPartitions = (() => {
    const cache = new Map();
    const go = (counts, melds) => {
      if (melds === 0) return counts.some((c) => c) ? [] : [[]];
      const k = key(counts) + "|" + melds;
      if (cache.has(k)) return cache.get(k);
      const tile = counts.findIndex((c) => c > 0);
      const results = [];
      if (tile >= 0) {
        if (counts[tile] >= 3) {
          const r = counts.slice();
          r[tile] -= 3;
          for (const rest of go(r, melds - 1)) results.push([[TRIPLET, tile], ...rest]);
        }
        if (tile < 27 && tile % 9 <= 6 && counts[tile + 1] && counts[tile + 2]) {
          const r = counts.slice();
          r[tile]--; r[tile + 1]--; r[tile + 2]--;
          for (const rest of go(r, melds - 1)) results.push([[SEQUENCE, tile], ...rest]);
        }
      }
      cache.set(k, results);
      return results;
    };
    return go;
  })();

  function winningPartitions(counts) {
    const melds = (counts.reduce((a, b) => a + b, 0) - 2) / 3;
    const out = [];
    counts.forEach((c, pairTile) => {
      if (c < 2) return;
      const r = counts.slice();
      r[pairTile] -= 2;
      for (const m of meldPartitions(r, melds)) out.push([[PAIR, pairTile], ...m]);
    });
    return out;
  }

  const contains = ([kind, v], tile) => (kind === SEQUENCE ? v <= tile && tile <= v + 2 : v === tile);

  function incomplete([kind, v], wait) {
    if (kind === PAIR) return [TANKI, [v]];
    if (kind === TRIPLET) return [TOITSU, [v, v]];
    const tiles = [v, v + 1, v + 2].filter((t) => t !== wait);
    const offset = wait - v;
    if (offset === 1) return [KANCHAN, tiles];
    if ((offset === 0 && v % 9 === 6) || (offset === 2 && v % 9 === 0)) return [PENCHAN, tiles];
    return [RYANMEN, tiles];
  }

  const completePrime = ([kind]) => (kind === PAIR ? TOITSU : kind === SEQUENCE ? SHUNTSU : KOUTSU);

  const compareCore = (a, b) => a[0] - b[0] || a[1][0] - b[1][0] || (a[1][1] ?? -1) - (b[1][1] ?? -1);

  function forEachWaitComponent(counts, visit) {
    for (let wait = 0; wait < 34; wait++) {
      if (counts[wait] === 4) continue;
      const completed = counts.slice();
      completed[wait]++;
      for (const partition of winningPartitions(completed)) {
        partition.forEach((component, selected) => {
          if (contains(component, wait)) visit(wait, partition, selected);
        });
      }
    }
  }

  // Returns { codes: sorted number[], cores: Set<string>, waits: Set<number> }.
  const analyze = memo((counts) => {
    const entries = new Set();
    const cores = new Set();
    const waits = new Set();
    forEachWaitComponent(counts, (wait, partition, selected) => {
      const [prime, tiles] = incomplete(partition[selected], wait);
      const coreParts = [[prime, tiles]];
      partition.forEach((c, i) => {
        if (i !== selected && c[0] === PAIR) coreParts.push([TOITSU, [c[1], c[1]]]);
      });
      coreParts.sort(compareCore);
      let product = 1;
      partition.forEach((c, i) => { product *= i === selected ? prime : completePrime(c); });
      entries.add(wait + ":" + product);
      cores.add(wait + "/" + coreParts.map(([p, t]) => p + "[" + t.join(".") + "]").join(";"));
      waits.add(wait);
    });
    const codes = [...entries].map((e) => Number(e.split(":")[1])).sort((a, b) => a - b);
    return { codes, cores, waits };
  });

  function reductions(counts) {
    const seen = new Map();
    for (let t = 0; t < 34; t++) {
      if (counts[t] >= 3) {
        const r = counts.slice();
        r[t] -= 3;
        seen.set(key(r), r);
      }
    }
    for (let s = 0; s < 27; s++) {
      if (s % 9 <= 6 && counts[s] && counts[s + 1] && counts[s + 2]) {
        const r = counts.slice();
        r[s]--; r[s + 1]--; r[s + 2]--;
        seen.set(key(r), r);
      }
    }
    return [...seen.values()];
  }

  const isSubset = (a, b) => a.size < b.size && [...a].every((x) => b.has(x));
  const setEq = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

  const pathologyProfile = memo((counts) => {
    const original = analyze(counts);
    let suppression = false;
    let ambiguity = false;
    for (const r of reductions(counts)) {
      const rem = analyze(r);
      if (!rem.codes.length) continue;
      if (isSubset(original.waits, rem.waits)) suppression = true;
      else if (setEq(rem.waits, original.waits) && isSubset(rem.cores, original.cores)) ambiguity = true;
    }
    if (suppression && ambiguity) return "both";
    if (suppression) return "suppressionOnly";
    if (ambiguity) return "ambiguityOnly";
    return "healthy";
  });

  function lookupId(size, codes) {
    const local = lookup[size] && lookup[size].get(codes.join(","));
    return local === undefined ? null : TABLE.idOffsets[size] + local;
  }

  function preservingReductions(counts, original) {
    return reductions(counts).filter((r) => {
      const a = analyze(r);
      return a.codes.length && setEq(a.cores, original.cores);
    });
  }

  function terminalClassification(counts, codes) {
    const id = lookupId(counts.reduce((a, b) => a + b, 0), codes);
    return id === null ? null : {
      waitDecompositionCodes: codes,
      pathologyProfile: pathologyProfile(counts),
      classificationId: id,
    };
  }

  // Map of irreducible classifications reachable by wait-core-preserving meld removal.
  const irreducible = memo((counts) => {
    const original = analyze(counts);
    const preserving = preservingReductions(counts, original);
    const out = new Map();
    if (preserving.length) {
      for (const r of preserving) for (const [k, v] of irreducible(r)) out.set(k, v);
      return out;
    }
    const classification = terminalClassification(counts, original.codes);
    if (classification) out.set(original.codes.join(",") + "|" + classification.pathologyProfile, classification);
    return out;
  });

  // `counts` is a 34-element array of tile counts.
  function classifyCounts(counts) {
    validate(counts);
    const { codes, waits } = analyze(counts);
    if (!codes.length) throw new NotTenpaiError("テンパイ形(標準形)ではありません");
    const found = irreducible(counts);
    if (!found.size) throw new UnknownIrreducibleClassificationError("固定の分類表に該当がありません");
    if (found.size !== 1) throw new AmbiguousReductionError("面子の取り除き方により分類が一意に定まりません");
    return { ...found.values().next().value, waits: [...waits].sort((a, b) => a - b) };
  }

  const classify = (text) => classifyCounts(parseHand(text));

  function classifyIrreducible(text) {
    const counts = parseHand(text);
    const original = analyze(counts);
    if (!original.codes.length || preservingReductions(counts, original).length) return null;
    const classification = terminalClassification(counts, original.codes);
    return classification && {...classification, waits: [...original.waits].sort((a, b) => a - b)};
  }

  function sevenPairsWait(counts) {
    let pairs = 0;
    let wait = null;
    for (const [tile, count] of counts.entries()) {
      if (count === 0) continue;
      if (count === 2) pairs++;
      else if (count === 1 && wait === null) wait = tile;
      else return null;
    }
    return pairs === 6 ? wait : null;
  }

  function tenpaiShapes(counts) {
    validate(counts);
    return { standard: analyze(counts).waits.size > 0, sevenPairsWait: sevenPairsWait(counts) };
  }

  function analyzeDiscards(counts) {
    validate(counts, [14]);
    const candidates = [];
    counts.forEach((count, discard) => {
      if (!count) return;
      const remaining = counts.slice();
      remaining[discard]--;
      const { waits } = analyze(remaining);
      const pairWait = sevenPairsWait(remaining);
      candidates.push({
        discard, remaining, standard: waits.size > 0, sevenPairsWait: pairWait,
        furiten: waits.has(discard) || pairWait === discard,
      });
    });
    return candidates;
  }

  const decompose = (text) => decomposeCounts(parseHand(text));

  function decomposeCounts(counts) {
    validate(counts, SIZES);
    const decompositions = new Map();
    forEachWaitComponent(counts, (wait, partition, selected) => {
      const parts = partition.map((part, i) => {
        const [prime, tiles] = i === selected
          ? incomplete(part, wait)
          : [completePrime(part), part[0] === SEQUENCE
            ? [part[1], part[1] + 1, part[1] + 2]
            : Array(part[0] === PAIR ? 2 : 3).fill(part[1])];
        return { kind: prime, tiles, winning: i === selected };
      });
      parts.sort((a, b) =>
        a.tiles[0] - b.tiles[0] || a.kind - b.kind ||
        a.tiles.length - b.tiles.length || Number(a.winning) - Number(b.winning));
      const entry = { wait, parts };
      decompositions.set(JSON.stringify(entry), entry);
    });
    if (!decompositions.size) throw new NotTenpaiError("テンパイ形(標準形)ではありません");
    return [...decompositions.values()].sort((a, b) => a.wait - b.wait);
  }

  const TILE_NAMES = (() => {
    const names = [];
    for (const s of "mps") for (let r = 1; r <= 9; r++) names.push(r + s);
    for (let r = 1; r <= 7; r++) names.push(r + "z");
    return names;
  })();

  return {
    classify, classifyCounts, classifyIrreducible, decompose, decomposeCounts, analyzeDiscards, parseHand, tenpaiShapes,
    parseInputHand: (text) => parseCounts(text, INPUT_SIZES), TILE_NAMES,
    WaitClassificationError, InvalidHandError, NotTenpaiError,
    UnknownIrreducibleClassificationError, AmbiguousReductionError,
  };
});
