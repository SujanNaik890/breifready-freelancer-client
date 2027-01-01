import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyze,
  seed,
  samples,
  lookup,
  score,
  detect,
} from "../app/engine.ts";
import { validChanges } from "../app/validation.ts";
for (const [i, lang] of ["en", "kn", "te"].entries()) {
  test(lang + " request preserves evidence, currency and uncertainty", () => {
    const body = samples[0][i],
      rows = analyze(body);
    assert.equal(detect(body), lang);
    assert.equal(score(rows), 38);
    assert.equal(rows[3].status, "Unclear");
    assert.match(rows[2].quote, /30,000/);
    assert.equal(rows[4].status, "Missing");
    assert.ok(rows.every((r) => r.evidence.every((x) => body.includes(x))));
    for (const [j, target] of ["en", "kn", "te"].entries())
      assert.equal(lookup(body, target), samples[0][j]);
  });
}
test("contradictions and exclusions need review", () => {
  for (const input of [
    "No online payments",
    "Do not add a login",
    "Without chat",
  ])
    assert.equal(analyze(input)[1].status, "Unclear");
  assert.equal(analyze("Deadline 15 Jan and 18 Jan")[3].status, "Unclear");
  assert.equal(analyze("Budget ₹200 and ₹400")[2].status, "Unclear");
  assert.equal(lookup("React PostgreSQL 129@xyz", "te"), undefined);
});
test("demo submitted vs approved", () => {
  const p = seed().projects[0];
  assert.equal(p.tasks.filter((t) => t.state).length, 13);
  assert.equal(p.tasks.filter((t) => t.state === 2).length, 10);
});
test("same version cannot be silently changed", () => {
  const a = seed().projects,
    b = structuredClone(a);
  assert.ok(validChanges(a, b));
  b[0].due = "2027-05-14";
  assert.ok(!validChanges(a, b));
  b[0].version++;
  b[0].history = [a[0]];
  assert.ok(!validChanges(a, b));
  b[0].approvals = [];
  b[0].tasks.forEach((t) => (t.state = 0));
  assert.ok(validChanges(a, b));
  const c = structuredClone(b);
  c[0].approvals = ["Client"];
  assert.ok(!validChanges(b, c));
  c[0].approvals = ["Freelancer"];
  assert.ok(validChanges(b, c));
  const d = structuredClone(c);
  d[0].approvals.push("Client");
  assert.ok(validChanges(c, d));
  assert.ok(!validChanges(b, d));
});
test("offsets, exclusions, technical terms and amounts", () => {
  const text =
    "  I need React. My budget is ₹35,200. Deadline 12 Jan or 15 Jan.";
  const rows = analyze(text);
  for (const row of rows)
    row.offsets.forEach(([a, b], i) =>
      assert.equal(text.slice(a, b), row.evidence[i]),
    );
  assert.ok(rows[3].conflict);
  assert.equal(lookup("ನನಗೆ 7 ಪುಟಗಳು ಬೇಕು", "en"), "I need 7 pages");
  assert.equal(lookup("I need React", "te"), "నాకు React కావాలి");
  assert.equal(lookup("ನನ್ನ ಬಜೆಟ್ ₹35,200", "te"), "నా బడ్జెట్ ₹35,200");
  assert.equal(
    lookup("నాకు ఆన్‌లైన్ చెల్లింపులు వద్దు", "en"),
    "I do not need online payments",
  );
});
