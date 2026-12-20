const assert = require("node:assert/strict");
const data = require("./data.js");
const frequency = require("./app.js");
const classifier = require("../classifier.js");

function waitKinds(hand) {
  const result = [];
  for (const [, digits, suit] of hand.matchAll(/([0-9]+)([mpsz])/g)) {
    for (const digit of digits) result.push(digit + suit);
  }
  return result;
}

assert.equal(data.length, 125);
assert.equal(data.reduce((sum, row) => sum + row.count, 0), 58801);
assert.deepEqual(Object.keys(data[0]).sort(),
  ["codes", "count", "hand", "id", "profile", "rank", "rankHigh", "rankLow", "waits"].sort());
for (const row of data) {
  const classified = classifier.classify(row.hand);
  assert.equal(classified.classificationId, row.id, row.hand);
  assert.equal(classified.pathologyProfile, row.profile, row.hand);
  assert.deepEqual(classified.waitDecompositionCodes, row.codes, row.hand);
  assert.deepEqual([...new Set(classifier.decompose(row.hand).map(item => item.wait))], classified.waits);
  assert.deepEqual(waitKinds(row.waits), classified.waits.map(wait => classifier.TILE_NAMES[wait]));
  assert.equal(frequency.classificationHref(row), `../#classification-${row.id}-${row.profile}`);
  assert.equal(frequency.sampleHref(row), `../classifier/?hand=${encodeURIComponent(row.hand)}`);
}

const grouped = frequency.groups(data);
assert(grouped.length < data.length);
assert(grouped.some(group => group.rows.length === 34 && group.count === 1));
assert.equal(frequency.rankLabel({low: 5, high: 5}), "5位");
assert.equal(frequency.rankLabel({low: 92, high: 125}), "92–125位（同順位）");
assert.equal(frequency.niceMax(125), 200);
assert(Math.abs(frequency.fit(data).alpha - 2.505738199868724) < 1e-10);
assert(Math.abs(frequency.fit(data, 11).alpha - 2.634903712418794) < 1e-10);
assert.equal(frequency.fit([{rank: 1, count: 1}, {rank: 1, count: 1}]), null);
console.log("frequency data and links ok");
