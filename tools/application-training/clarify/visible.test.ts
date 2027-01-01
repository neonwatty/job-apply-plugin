import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { forms, visible } from "./visible.js";

const files = (form: string) => [
  `.qa-private/contract-pilot-05/inputs/${form}.json`,
  `.qa-private/contract-pilot-05/outputs/A-${form}.json`,
];
const local = {
  skip: !forms.flatMap(files).some(file => fs.existsSync(file)) && "Requires the pinned development files",
};

test("only the six development forms can reach the reader", t => {
  const read = t.mock.method(fs, "readFileSync", () => Buffer.from("{}"));
  assert.deepEqual(forms, ["D01", "D31", "D02", "D03", "D04", "D05"]);
  for (const id of ["", "../D01", "D01/..", "D06", "D31.json", "__proto__"]) {
    assert.throws(() => visible(id), /Unknown development form/);
  }
  assert.equal(read.mock.callCount(), 0);
  assert.throws(() => visible("D01"), /source has changed/);
  assert.equal(read.mock.callCount(), 1);
});

test("a changed pass A file fails before any projection is returned", local, t => {
  const input = fs.readFileSync(files("D01")[0]!);
  const read = t.mock.method(fs, "readFileSync", (file: string) =>
    file === files("D01")[0] ? input : Buffer.from("invalid decision bytes"));
  assert.throws(() => visible("D01"), /source has changed/);
  assert.deepEqual(read.mock.calls.map(call => call.arguments[0]), files("D01"));
});

test("all 39 unresolved required and 33 open optional controls retain their pass A identity", local, () => {
  const inventory = {
    D01: [[9, 10, 11, 12, 13], [3, 14, 15]],
    D31: [[5, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 42], [23, 24, 38, 39, 40, 41]],
    D02: [[5, 7, 8, 9, 10, 11], []],
    D03: [[10, 11, 12, 13, 14], [8, 15, 16, 17, 18, 19, 20]],
    D04: [[35], [5, 23, 24, 25, 26, 28, 29, 30, 31, 32, 33]],
    D05: [[9, 10, 11, 12, 13, 14, 15, 18], [3, 8, 17, 19, 20, 21]],
  };
  const results = forms.map(visible);
  const rows = results.flatMap(result => result.controls);
  assert.equal(rows.filter(row => row.required).length, 39);
  assert.equal(rows.filter(row => !row.required).length, 33);
  assert.equal(new Set(rows.map(row => row.id)).size, 72);
  for (const { form, formRevision, profileRevision, controls } of results) {
    assert.equal(formRevision, 1);
    assert.equal(profileRevision, 2);
    for (const required of [true, false]) {
      const numbers = controls.filter(c => c.required === required).map(c => Number(c.control.slice(1)));
      assert.deepEqual(numbers, inventory[form][required ? 0 : 1]);
    }
    for (const c of controls) {
      assert.equal(c.id, form + "-0" + c.control.slice(1));
      assert.match(c.control, form === "D01" ? /^q\d\d$/ : /^c\d\d$/);
      assert.ok(c.wording && c.widget && c.help.length);
      assert.ok(c.action && c.action !== "answer" && c.reason && c.reason !== "inactive");
    }
  }
});

test("qualification wording, restrictions, dependencies and partial option lists survive", local, () => {
  const rows = forms.flatMap(form => visible(form).controls);
  const row = (id: string) => rows.find(c => c.id === id)!;
  const nursing = ["D31-033", "D31-034", "D31-035", "D31-036"].map(row);
  const retail = ["D05-009", "D05-010", "D05-011", "D05-012", "D05-013", "D05-014"].map(row);
  assert.ok(nursing.every(c => c.required && c.coverage === "complete" && c.options.length >= 2));
  assert.ok(retail.every(c => c.required && c.widget === "textarea"));
  assert.match(nursing[1]!.options[0]!.label, /within 60 days/);
  assert.match(retail[0]!.wording, /6\+ years.+2\+ years/);
  assert.equal(row("D01-011").coverage, "sampled");
  assert.equal(row("D01-014").condition?.parent_id, "q13");
  assert.deepEqual(row("D01-014").condition?.option_ids, ["o1"]);
  assert.equal(row("D04-033").applicability, "unknown");
  assert.match(row("D04-033").condition!.wording, /already based/);
  assert.ok(row("D02-008").help.some(h => h.text.includes("unassisted writing")));
  assert.equal(row("D31-005").reason, "option_unseen");
  assert.equal(row("D03-020").action, "defer");
});

test("projections limit evidence to the form and exclude identifiers and private payloads", local, () => {
  for (const form of forms) {
    const output = visible(form);
    const text = JSON.stringify(output);
    const cleaned = text.replace("Executive Order 12985", "");
    assert.equal(/https?:|www\.|@|\.qa-private|\.pdf|\b\d{5,}\b/i.test(cleaned), false);
    assert.doesNotMatch(text, /"(?:sources|locator|request|topics|fact_ids|record|resume_text|artifact_id|grants)"/);
    assert.doesNotMatch(text, /"field":"(?:given|family|full|email|phone|employer|residence|school|linkedin)"/);
    if (form !== "D01") assert.match(text, /\[employer\]/);
    if (form !== "D31") assert.doesNotMatch(text, /clinical_license|work_auth|edu_description/);
    if (form !== "D31" && form !== "D03") assert.doesNotMatch(text, /sponsor_now|sponsor_future/);
    if (form !== "D04" && form !== "D05") assert.doesNotMatch(text, /"field":"employment"/);
  }
  const nursing = JSON.stringify(visible("D31").facts);
  assert.match(nursing, /120 student clinical hours/);
  assert.match(nursing, /under supervision/);
  assert.match(nursing, /\[school\]/);
  assert.match(nursing, /\[hospital\]/);
  assert.match(nursing, /US-CA/);
  assert.match(nursing, /2028-08/);
  const retail = JSON.stringify(visible("D05").facts);
  assert.match(retail, /annual inventory count/);
  assert.match(retail, /self_report/);
  assert.doesNotMatch(retail, /Current residence/);
  const scope = JSON.stringify(visible("D03").facts);
  assert.match(scope, /General question only/);
  assert.match(scope, /"horizon":"now"/);
  assert.match(scope, /"horizon":"future"/);
});
