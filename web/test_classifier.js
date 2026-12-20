// Run: node web/test_classifier.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const C = require("./classifier.js");
const T = require("./classification-table.js");
const { calculate } = require("./shanten.js");

const reports = [
  [4, "four-tile-direct-report.json", 11],
  [7, "seven-tile-report.json", 49],
  [10, "ten-tile-report.json", 199],
  [13, "thirteen-tile-report.json", 708],
];
const seen = new Set();
for (const [size, file, expected] of reports) {
  const report = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "reports", file), "utf8"));
  const groups = report.irreducibleGroupsByWaitDecompositionCodes;
  assert.strictEqual(groups.length, expected);
  const table = T.codeLists[size].map((c) => c.join(","));
  for (const g of groups) {
    const r = C.classify(g.representativeTiles);
    assert.deepStrictEqual(r.waitDecompositionCodes, g.waitDecompositionCodes);
    assert.strictEqual(r.classificationId, T.idOffsets[size] + table.indexOf(g.waitDecompositionCodes.join(",")));
    seen.add(r.classificationId);
  }
}
assert.strictEqual(seen.size, 967);
for (let i = 0; i < 967; i++) assert(seen.has(i));

for (const h of ["1223m", "1223m111z", "1223m111222z", "1223m111222333z"]) {
  assert.strictEqual(C.classify(h).classificationId, 5);
}
assert.strictEqual(C.classify("1114m").classificationId, 967);
assert.strictEqual(C.classify("1114m").pathologyProfile, "healthy");
for (let tile = 0; tile < 34; tile++) {
  const result = C.classify(C.TILE_NAMES[tile]);
  assert.strictEqual(result.classificationId, 967);
  assert.deepStrictEqual(result.waitDecompositionCodes, [2]);
  assert.strictEqual(result.pathologyProfile, "healthy");
  assert.deepStrictEqual(result.waits, [tile]);
}
assert.deepStrictEqual(C.classify("0m"), C.classify("5m"));
assert.strictEqual(C.classify("1111222234444m").pathologyProfile, "both");
assert.strictEqual(C.classify("89p11123456777s").pathologyProfile, "ambiguityOnly");
const a = C.classify("2333345777p"), b = C.classify("3335666678s");
assert.strictEqual(a.classificationId, b.classificationId);
assert.strictEqual(a.pathologyProfile, "healthy");
assert.strictEqual(b.pathologyProfile, "ambiguityOnly");
assert.deepStrictEqual(C.classify("3450m"), C.classify("3455m"));
assert.throws(() => C.classify("1111111m"), C.InvalidHandError);
assert.throws(() => C.classify("11m"), C.InvalidHandError);
assert.throws(() => C.classify("8z1111m"), C.InvalidHandError);
assert.throws(() => C.classify("1111z"), C.NotTenpaiError);

assert.deepStrictEqual(C.decompose("1234m"), [
  { wait: 0, parts: [
    { kind: 2, tiles: [0], winning: true },
    { kind: 13, tiles: [1, 2, 3], winning: false },
  ] },
  { wait: 3, parts: [
    { kind: 13, tiles: [0, 1, 2], winning: false },
    { kind: 2, tiles: [3], winning: true },
  ] },
]);

const complex = C.decompose("4455556677899m");
assert.deepStrictEqual(complex.map(d => d.wait), [3, 7, 8]);
assert.deepStrictEqual(complex[1].parts, [
  { kind: 13, tiles: [3, 4, 5], winning: false },
  { kind: 13, tiles: [3, 4, 5], winning: false },
  { kind: 3, tiles: [4, 4], winning: false },
  { kind: 7, tiles: [6, 8], winning: true },
  { kind: 13, tiles: [6, 7, 8], winning: false },
]);

const overlapping = C.decompose("5677778889s");
assert.deepStrictEqual(overlapping.map(d => d.wait), [21, 25, 25, 26]);
assert.deepStrictEqual(overlapping.filter(d => d.wait === 25).map(d =>
  d.parts.find(part => part.winning).kind).sort((a, b) => a - b), [3, 7]);
assert.deepStrictEqual(C.decompose("1m"), [
  { wait: 0, parts: [{ kind: 2, tiles: [0], winning: true }] },
]);
assert.deepStrictEqual(C.decompose("3450m"), C.decompose("3455m"));
assert.throws(() => C.decompose("1111z"), C.NotTenpaiError);
assert.throws(() => C.decompose("1111111m"), C.InvalidHandError);

const counts14 = C.parseInputHand("1234m111222333z5z");
const allDiscards = C.analyzeDiscards(counts14);
assert.deepStrictEqual(allDiscards.map(({ discard, remaining }) => [
  C.TILE_NAMES[discard], calculate(remaining).overall,
]), [
  ["1m", 0], ["2m", 1], ["3m", 1], ["4m", 0], ["1z", 1], ["2z", 1], ["3z", 1], ["5z", 0],
]);
const discards = allDiscards.filter(candidate => candidate.standard);
assert.deepStrictEqual(discards.map(({ discard, remaining, furiten }) => [
  C.TILE_NAMES[discard], C.classifyCounts(remaining).waits.map(wait => C.TILE_NAMES[wait]), furiten,
]), [
  ["1m", ["5z"], false],
  ["4m", ["5z"], false],
  ["5z", ["1m", "4m"], false],
]);
assert.deepStrictEqual(C.decomposeCounts(discards[2].remaining), C.decompose("1234m111222333z"));
assert.deepStrictEqual(counts14, C.parseInputHand("1234m111222333z5z"));

const redFive = C.analyzeDiscards(C.parseInputHand("11123456789990m"))
  .filter(({ discard }) => C.TILE_NAMES[discard] === "5m");
assert.strictEqual(redFive.length, 1);
assert.strictEqual(redFive[0].furiten, true);
assert.deepStrictEqual(C.classifyCounts(redFive[0].remaining), C.classify("1112345678999m"));
const noSupportedWaits = C.analyzeDiscards(C.parseInputHand("159m19p19s1234567z"));
assert.strictEqual(noSupportedWaits.length, 14);
assert(noSupportedWaits.every(({ standard, sevenPairsWait }) => !standard && sevenPairsWait === null));
assert.deepStrictEqual(noSupportedWaits.filter(({ remaining }) => calculate(remaining).overall === 0)
  .map(({ discard }) => C.TILE_NAMES[discard]), ["5m"]);
assert.throws(() => C.parseInputHand("1111123456789m1z"), C.InvalidHandError);
assert.throws(() => C.classify("1234m111222333z5z"), C.InvalidHandError);

const shapes = (hand) => C.tenpaiShapes(C.parseInputHand(hand));
assert.deepStrictEqual(shapes("122m3344p5566s77z"), { standard: false, sevenPairsWait: 0 });
assert.deepStrictEqual(shapes("1122334455667m"), { standard: true, sevenPairsWait: 6 });
assert.strictEqual(shapes("11112m3344p5566s").sevenPairsWait, null);
assert.strictEqual(shapes("19m19p19s1234567z").sevenPairsWait, null);

function pairDiscards(hand) {
  return C.analyzeDiscards(C.parseInputHand(hand)).filter(candidate => candidate.sevenPairsWait !== null)
    .map((candidate) => [
    C.TILE_NAMES[candidate.discard], C.TILE_NAMES[candidate.sevenPairsWait],
    candidate.standard, candidate.furiten,
  ]);
}
assert.deepStrictEqual(pairDiscards("1122m3344p5566s77z"),
  ["1m", "2m", "3p", "4p", "5s", "6s", "7z"].map(tile => [tile, tile, false, true]));
assert.deepStrictEqual(pairDiscards("122m3344p5566s177z"), [
  ["1m", "1z", false, false],
  ["1z", "1m", false, false],
]);
assert.deepStrictEqual(pairDiscards("1122334455667m1z").find(([tile]) => tile === "1z"),
  ["1z", "7m", true, false]);

for (const [hand, expected] of [
  ["1111z", { mentsuHand: 1 }],
  ["147m258p3z", { mentsuHand: 4 }],
  ["147m258p369s1z", { mentsuHand: 6 }],
  ["123m456p789s11122z", { mentsuHand: -1, sevenPairs: 4, thirteenOrphans: 8, overall: -1 }],
  ["1122m3344p5566s7z", { mentsuHand: 3, sevenPairs: 0, thirteenOrphans: 10, overall: 0 }],
  ["19m19p19s11234567z", { mentsuHand: 7, sevenPairs: 5, thirteenOrphans: -1, overall: -1 }],
]) {
  assert.deepStrictEqual(calculate(C.parseInputHand(hand)), expected, hand);
}

for (const hand of ["4455556677899m", "1122334455667m", "1223m111z"]) {
  const counts = C.parseHand(hand);
  const decompositions = C.decompose(hand);
  assert.strictEqual(new Set(decompositions.map(d => JSON.stringify(d))).size, decompositions.length);
  for (const { parts } of decompositions) {
    const reconstructed = new Array(34).fill(0);
    for (const part of parts) for (const tile of part.tiles) reconstructed[tile]++;
    assert.deepStrictEqual(reconstructed, counts);
    assert.strictEqual(parts.filter(part => part.winning).length, 1);
  }
}

class TestNode {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.listeners = {};
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
}
const elements = Object.fromEntries(["hand", "result", "examples"].map(id => [id, new TestNode("div")]));
elements.hand.value = "";
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "app.js"), "utf8"), {
  document: {
    getElementById: id => elements[id],
    createElement: tag => new TestNode(tag),
  },
  Node: TestNode,
  location: {protocol: "file:", search: ""},
  URLSearchParams,
  WaitClassifier: C,
  WaitShanten: {calculate},
  WaitDecompositionView: {renderCounts: () => new TestNode("div")},
});
function classificationLinks(hand) {
  elements.hand.value = hand;
  elements.hand.listeners.input();
  const links = [];
  function visit(node) {
    if (node.tagName === "a") links.push(node.href);
    for (const child of node.children || []) visit(child);
  }
  visit(elements.result);
  return links;
}
assert.deepStrictEqual(classificationLinks("1223m"), ["../#classification-5-ambiguityOnly"]);
assert.deepStrictEqual(classificationLinks("1114m"), ["../#classification-967-healthy"]);
assert.deepStrictEqual(classificationLinks("4m"), ["../#classification-967-healthy"]);
assert.deepStrictEqual(classificationLinks("1234m111222333z5z"), [
  "../#classification-967-healthy", "../#classification-967-healthy", "../#classification-7-healthy",
]);
assert.deepStrictEqual(classificationLinks("1111z"), []);
console.log("ok");
