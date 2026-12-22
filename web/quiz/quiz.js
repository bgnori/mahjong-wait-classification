(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("../classifier.js") : root.WaitClassifier);
  if (node) module.exports = api;
  else root.WaitQuiz = api;
})(globalThis, function (classifier) {
  "use strict";

  const BOUNDARIES = [950, 990, 999];
  const MAX_QUESTIONS = 20;
  const REVERSALS = 6;
  const ATTEMPTS_PER_CLASS = 4;
  const SUITS = "mpsz";
  const key = row => `${row.id}:${row.profile}`;

  function frequencyBands(rows) {
    const ranked = [...rows].sort((a, b) => b.count - a.count);
    const total = ranked.reduce((sum, row) => sum + row.count, 0);
    if (!total) throw new Error("頻度データがありません");
    const bands = [];
    let accumulated = 0, start = 0, boundary = 0;
    for (let i = 0; i < ranked.length; i++) {
      accumulated += ranked[i].count;
      if (ranked[i + 1]?.count === ranked[i].count) continue;
      const previousBoundary = boundary;
      while (boundary < BOUNDARIES.length && accumulated * 1000 > total * BOUNDARIES[boundary]) boundary++;
      if (boundary !== previousBoundary || i + 1 === ranked.length) {
        bands.push({from: start + 1, to: i + 1, rows: ranked.slice(start, i + 1)});
        start = i + 1;
      }
    }
    return bands;
  }

  function draw(items, random) {
    return items.splice(Math.floor(random() * items.length), 1)[0];
  }

  function tileTypes(text) {
    return [...text.matchAll(/([0-9]+)([mpsz])/g)].flatMap(([, digits, suit]) =>
      [...digits].map(digit => SUITS.indexOf(suit) * 9 + (Number(digit) || 5) - 1));
  }

  function notation(tiles) {
    const groups = ["", "", "", ""];
    for (const tile of [...tiles].sort((a, b) => a - b)) groups[Math.floor(tile / 9)] += tile % 9 + 1;
    return groups.map((digits, suit) => digits && digits + SUITS[suit]).join("");
  }

  function transform(hand, waits, random) {
    const used = [...new Set([...hand, ...waits])];
    const availableSuits = [0, 1, 2];
    const availableHonors = [27, 28, 29, 30, 31, 32, 33];
    const map = new Map();
    for (let suit = 0; suit < 3; suit++) {
      const tiles = used.filter(tile => Math.floor(tile / 9) === suit);
      if (!tiles.length) continue;
      const dest = draw(availableSuits, random) * 9;
      const direction = random() < 0.5 ? 1 : -1;
      const signed = tiles.map(tile => (tile % 9) * direction);
      const min = Math.min(...signed), max = Math.max(...signed);
      const offset = -min + Math.floor(random() * (9 - (max - min)));
      tiles.forEach((tile, i) => map.set(tile, dest + signed[i] + offset));
    }
    for (const tile of used.filter(tile => tile >= 27)) map.set(tile, draw(availableHonors, random));
    return {hand: notation(hand.map(tile => map.get(tile))), waits: notation(waits.map(tile => map.get(tile)))};
  }

  function pickQuestion(rows, reserve, seen, random) {
    const remaining = [...rows];
    while (remaining.length) {
      const row = draw(remaining, random);
      const hand = tileTypes(row.hand), waits = tileTypes(row.waits);
      const tried = new Set();
      for (let i = 0; i < ATTEMPTS_PER_CLASS; i++) {
        const candidate = transform(hand, waits, random);
        const identity = `${candidate.hand}:${candidate.waits}`;
        if (tried.has(identity) || seen.has(candidate.hand)) continue;
        tried.add(identity);
        const actual = classifier.classifyIrreducible(candidate.hand);
        if (actual && actual.classificationId === row.id && actual.pathologyProfile === row.profile &&
            actual.waitDecompositionCodes.join(",") === row.codes.join(",") &&
            notation(actual.waits) === candidate.waits) {
          return {hand: candidate.hand, waits: actual.waits};
        }
      }
    }
    const eligible = rows.map(row => reserve[key(row)].filter(([hand]) => !seen.has(hand)))
      .filter(pool => pool.length);
    if (!eligible.length) return null;
    const pool = draw(eligible, random);
    const [hand, waits] = draw(pool, random);
    return {hand, waits};
  }

  function createStaircase(bandCount) {
    let band = 0, streak = 0, lastDirection = 0, blocked = 0, questions = 0;
    const reversals = [];
    return {
      get band() { return band; },
      get blocked() { return blocked; },
      get ended() { return reversals.length === REVERSALS || questions === MAX_QUESTIONS; },
      get estimate() {
        if (reversals.length < REVERSALS) return null;
        const retained = reversals.slice(2);
        return retained.reduce((sum, from) => sum + from, 0) / retained.length;
      },
      answer(correct) {
        if (this.ended) throw new Error("終了後に昇降できません");
        questions++;
        streak = correct ? streak + 1 : 0;
        const direction = !correct ? -1 : streak === 2 ? 1 : 0;
        if (!direction) return;
        streak = 0;
        const next = band + direction;
        if (next < 0 || next >= bandCount) {
          blocked = direction;
          return;
        }
        blocked = 0;
        if (lastDirection && direction !== lastDirection) reversals.push(band);
        lastDirection = direction;
        band = next;
      },
    };
  }

  function createSession(rows, reserve, random = Math.random) {
    const bands = frequencyBands(rows);
    const staircase = createStaircase(bands.length);
    const seen = new Set(), answers = [];
    let question, endReason;

    function nextQuestion() {
      question = pickQuestion(bands[staircase.band].rows, reserve, seen, random);
      if (!question) endReason = "shortage";
      else {
        question = {...question, tier: staircase.band + 1};
        seen.add(question.hand);
      }
    }
    nextQuestion();

    return {
      get hand() { return question?.hand; },
      get number() { return answers.length + 1; },
      get result() {
        return endReason && {
          endReason, blocked: staircase.blocked, estimate: staircase.estimate, answers, bands,
        };
      },
      answer(selected) {
        if (!question || endReason) throw new Error("回答できる問題がありません");
        const correct = selected.length === question.waits.length &&
          question.waits.every(tile => selected.includes(tile));
        answers.push({...question, selected: [...selected], correct});
        staircase.answer(correct);
        if (staircase.ended) endReason = staircase.estimate === null ? "limit" : "estimate";
        else nextQuestion();
      },
    };
  }

  return {MAX_QUESTIONS, frequencyBands, createStaircase, createSession, tileTypes};
});
