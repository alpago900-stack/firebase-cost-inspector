const test = require("node:test"),
  assert = require("node:assert/strict");
const { inspect, estimate, report, scan } = require("./inspect");
const rules = (s) =>
  inspect("example.ts", "import * as f from 'firebase/firestore';\n" + s).map(
    (x) => x.rule,
  );
test("aliases and game fixture", () =>
  assert.deepEqual(
    scan("demo.ts").findings.map((r) => r.rule),
    ["CLEANUP", "BOUND", "LOOP", "BOUND", "REPEAT"],
  ));
test("limited live query", () =>
  assert.deepEqual(
    rules("const stop=f.onSnapshot(f.query(ref,f.limit(3)),cb)"),
    [],
  ));
test("duplicates", () =>
  assert.deepEqual(
    rules("const a=f.onSnapshot(q,cb); const b=f.onSnapshot(q,cb2)"),
    ["DUPLICATE"],
  ));
test("ignore comments and unrelated calls", () =>
  assert.deepEqual(rules("getDocs(x); // f.onSnapshot(q,cb)"), []));
test("nested function", () =>
  assert.deepEqual(rules("while(ok){const read=()=>f.getDoc(ref)}"), []));
test("map", () =>
  assert.deepEqual(rules("ids.map(id=>f.getDoc(id))"), ["REPEAT"]));
test("escape path", () =>
  assert.ok(!report([{ file: "<img>" }]).includes("<img>")));
test("syntax", () => assert.throws(() => rules("const =")));
const base = {
  users: 1000,
  sessions: 2,
  queries: 4,
  docs: 25,
  changes: 0,
  writes: 5,
  freeR: 0,
  freeW: 0,
  rateR: 0.06,
  rateW: 0.18,
  days: 30,
};
test("daily quota", () =>
  assert.equal(estimate({ ...base, freeR: 100000, freeW: 20000 }).cost, 1.8));
test("empty query", () =>
  assert.equal(estimate({ ...base, docs: 0 }).reads, 8000));
test("demo cost", () => assert.equal(estimate(base).cost, 4.14));
