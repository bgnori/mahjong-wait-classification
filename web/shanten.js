// Port of mahjong-shanten-calculation/calculator.go (5aeb60e) for normalized
// tile counts. Short hands are evaluated without any known fixed-tile occupancy.
(function (root) {
  "use strict";

  const BLOCKS = [[0, 9], [9, 9], [18, 9], [27, 7]];
  const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
  const costs = (melds) => Array.from({ length: melds + 1 }, () => [Infinity, Infinity]);

  function localMinimumCosts(hand, start, size, targetMelds) {
    const suited = size === 9;
    const capacity = Array.from({ length: size }, (_, index) => 1 << (3 * index));
    const initial = capacity.reduce((bits, unit) => bits + 4 * unit, 0);
    const available = (remaining, index) => (remaining >>> (3 * index)) & 7;
    const cache = new Map();

    function solve(index, remaining, melds, pair) {
      if (melds === 0 && pair === 0) return 0;
      if (index === size) return Infinity;
      const key = remaining * 256 + index * 16 + melds * 2 + pair;
      const cached = cache.get(key);
      if (cached !== undefined) return cached;

      const here = available(remaining, index);
      const unit = capacity[index];
      const surplus = Math.max(0, hand[start + index] - (4 - here));
      let best = solve(index + 1, remaining - here * unit, melds, pair);
      if (melds && here >= 3) {
        best = Math.min(best, Math.max(0, 3 - surplus) +
          solve(index, remaining - 3 * unit, melds - 1, pair));
      }
      if (melds && suited && here && index + 2 < size) {
        const next = available(remaining, index + 1);
        const last = available(remaining, index + 2);
        if (next && last) {
          const missing = Number(surplus === 0) +
            Number(hand[start + index + 1] <= 4 - next) +
            Number(hand[start + index + 2] <= 4 - last);
          best = Math.min(best, missing +
            solve(index, remaining - unit - capacity[index + 1] - capacity[index + 2], melds - 1, pair));
        }
      }
      if (pair && here >= 2) {
        best = Math.min(best, Math.max(0, 2 - surplus) +
          solve(index, remaining - 2 * unit, melds, 0));
      }
      cache.set(key, best);
      return best;
    }

    return costs(targetMelds).map((row, melds) => row.map((_, pair) => solve(0, initial, melds, pair)));
  }

  function mentsuShanten(hand, targetMelds) {
    let dp = costs(targetMelds);
    dp[0][0] = 0;
    for (const [start, size] of BLOCKS) {
      const local = localMinimumCosts(hand, start, size, targetMelds);
      const next = costs(targetMelds);
      for (let used = 0; used <= targetMelds; used++) {
        for (let pair = 0; pair <= 1; pair++) {
          if (dp[used][pair] === Infinity) continue;
          for (let melds = 0; used + melds <= targetMelds; melds++) {
            for (let addPair = 0; pair + addPair <= 1; addPair++) {
              next[used + melds][pair + addPair] = Math.min(next[used + melds][pair + addPair],
                dp[used][pair] + local[melds][addPair]);
            }
          }
        }
      }
      dp = next;
    }
    return dp[targetMelds][1] - 1;
  }

  // Accepts counts already validated by WaitClassifier.parseInputHand.
  function calculate(hand) {
    const size = hand.reduce((sum, count) => sum + count, 0);
    const mentsuHand = mentsuShanten(hand, Math.floor((size - 1) / 3));
    if (size < 13) return { mentsuHand };
    const pairs = hand.filter(count => count >= 2).length;
    const distinct = hand.filter(count => count > 0).length;
    const sevenPairs = 6 - pairs + Math.max(0, 7 - distinct);
    const orphans = ORPHANS.map(index => hand[index]);
    const thirteenOrphans = 13 - orphans.filter(count => count > 0).length -
      Number(orphans.some(count => count >= 2));
    return { mentsuHand, sevenPairs, thirteenOrphans, overall: Math.min(mentsuHand, sevenPairs, thirteenOrphans) };
  }

  if (typeof module === "object" && module.exports) module.exports = { calculate };
  else root.WaitShanten = { calculate };
})(typeof self !== "undefined" ? self : this);
