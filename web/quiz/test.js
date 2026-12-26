"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const classifier = require("../classifier.js");
const data = require("../frequency/data-expanded.js");
const {frequencyBands, createStaircase, createSession} = require("./quiz.js");

test("frequency bands use inclusive lower bounds, preserve ties, and omit empty bands", () => {
  assert.deepEqual(frequencyBands(data).map(band => [band.from, band.to]),
    [[1, 10], [11, 39], [40, 131], [132, 247]]);
  assert.deepEqual(frequencyBands([4, 5, 5, 157, 158, 158, 4999, 5000, 5000].map(count => ({count})))
    .map(band => band.rows.map(row => row.count)),
    [[5000, 5000], [4999, 158, 158], [157, 5, 5], [4]]);
  assert.deepEqual(frequencyBands([{count: 5000}, {count: 4}]).map(band => [band.from, band.to]),
    [[1, 1], [2, 2]]);
});

test("boundary attempts stay put and reset the streak", () => {
  const stair = createStaircase(2);
  stair.answer(false);
  assert.equal(stair.blocked, -1);
  stair.answer(true);
  assert.equal(stair.band, 0);
  stair.answer(true);
  assert.equal(stair.band, 1);
  stair.answer(true);
  stair.answer(true);
  assert.equal(stair.blocked, 1);
  stair.answer(false);
  assert.equal(stair.band, 0);
  assert.equal(stair.estimate, null);
});

test("fourth reversal on question 14 estimates from only the last two reversal origins", () => {
  const stair = createStaircase(4);
  const answers = [false, false, true, true, true, true, false, true, true, true, true, false, true, true];
  for (const answer of answers.slice(0, -1)) stair.answer(answer);
  assert.equal(stair.ended, false);
  stair.answer(answers.at(-1));
  assert.equal(stair.ended, true);
  assert.equal(stair.estimate, 2.5);
});

test("question 14 ends without an estimate when reversals are insufficient", () => {
  const stair = createStaircase(4);
  for (let i = 0; i < 13; i++) stair.answer(false);
  assert.equal(stair.ended, false);
  stair.answer(false);
  assert.equal(stair.ended, true);
  assert.equal(stair.estimate, null);
  assert.throws(() => stair.answer(false));
});

test("generated question is irreducible; a repeated candidate uses reserve, then reports shortage", () => {
  assert.equal(classifier.classifyIrreducible("1114m"), null);
  const single = data.find(row => row.id === 967);
  const session = createSession([single], {"967:healthy": [["1m", [0]], ["1z", [27]]]}, () => 0);
  assert.equal(session.hand, "1m");
  session.answer([0, 1]);
  assert.equal(session.hand, "1z");
  session.answer([27]);
  assert.equal(session.result.endReason, "shortage");
  assert.deepEqual(session.result.answers.map(row => row.correct), [false, true]);
  assert.deepEqual(session.result.answers.map(row => row.tier), [1, 1]);
});

test("each answer records the tier in which it was asked, before moving", () => {
  const rows = data.slice(0, 11);
  const reserve = Object.fromEntries(rows.map(row => [`${row.id}:${row.profile}`, []]));
  const session = createSession(rows, reserve, () => 0);
  for (let i = 0; i < 2; i++) {
    session.answer(classifier.classifyIrreducible(session.hand).waits);
  }
  session.answer([]);
  while (!session.result) session.answer([]);
  assert.deepEqual(session.result.answers.slice(0, 3).map(row => row.tier), [1, 1, 2]);
});
