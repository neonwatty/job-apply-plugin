import { createHash } from "node:crypto";
import fs from "node:fs";

export const forms = ["D01", "D31", "D02", "D03", "D04", "D05"] as const;
type Form = (typeof forms)[number];

// The input and its pass A decisions are the only two reads for a form.
// Check both byte strings before interpreting any of their content.
const pins: Record<Form, [input: string, decisions: string]> = {
  D01: [
    "e15ced6f7a1c049755c3222a004a1e7e187f3acb6858eddaed4ae65b224273c0",
    "3c1e417e943489c1241de2bdd1a5a15f1345c1009241e24daa44e80ac156bb04",
  ],
  D31: [
    "f67a5d3bc3baad97906324b5d9f6d06bf110cccba4c53413e33772786ba0e1cd",
    "366ef98c9e286c2ed2684783ad7964603b4a31bed82a3361c30dfed6f30e587e",
  ],
  D02: [
    "b1edeb6971646dd2016ab319f642eb1d37cb35016124e242ce5d1df81e4e243e",
    "24ac20954845309f9882b8f07247b8f951206293c1c0998df0408e01c1b6ef57",
  ],
  D03: [
    "96215d4ddc958c04cc06ae9b350ea601d9d7c23f3566dadd519eee5c2de78ef6",
    "3503cd8a22d1e237fef5ceb6252c9b9139562b572cd79f403f178297903b3f01",
  ],
  D04: [
    "c00e2101299e9ed64b7fb22cca39947a68186512c2587e814700f32bd8b1f0fb",
    "c9b75ca19e49a7ea10d16763800044b07fe08253731ee28c606b7bac75305e2f",
  ],
  D05: [
    "df46feee920f757fe6c240fa9f40b663ccb0760295331392f48a17d3f7163766",
    "b1f5cbdba97892f631910319bbb970e09a3e782e086ce81843d6de72de1efa2b",
  ],
};

type Observation = {
  step: string;
  wording: string;
  instructions: { kind: string; text: string }[];
  required: "required" | "optional";
  applicability: string;
  condition: null | { parent_id: string | null; wording: string; option_ids: string[] };
  kind: string;
  choices: { coverage: string; options: { id: string; label: string }[] };
};

type Evidence = {
  state: string;
  as_of: string;
  scope: { purpose: string; jurisdiction?: string; employer?: string; horizon?: string };
};

type Profile = {
  profile_id: string;
  revision: number;
  facts: (Evidence & { field: string; record?: string; value: string | boolean })[];
  role_evidence: (Evidence & {
    type: string;
    subject: string;
    value: { claim: string; from?: string; to?: string };
  })[];
};

type Input = {
  form: { form_id: string; revision: number; controls: { id: string; observation: Observation }[] };
  candidate: Profile;
};

type PassA = {
  form_id: string;
  form_revision: number;
  profile_id: string;
  profile_revision: number;
  decisions: { control_id: string; action: string; reason: string }[];
};

function pinned(file: string, digest: string): Buffer {
  const bytes = fs.readFileSync(`.qa-private/contract-pilot-05/${file}.json`);
  if (createHash("sha256").update(bytes).digest("hex") !== digest) {
    throw new Error("Development projection source has changed");
  }
  return bytes;
}

// These anchors are specific to the six pinned observations. Keep organization
// names out of the code as well as the projection.
const anchors: Record<Exclude<Form, "D01">, RegExp> = {
  D31: /employment with (.+?) System or any of its affiliates/,
  D02: /interesting aspects of (.+?) that you are excited/,
  D03: /other positions within (.+?)\?/,
  D04: /privacy notice of (.+?)\./,
  D05: /^(.+?) is an equal opportunity employer\./m,
};

function redactor(id: Form, observations: Observation[]) {
  const text = observations.flatMap(o => [o.wording, ...o.instructions.map(i => i.text)]).join("\n");
  const organization = id === "D01" ? undefined : anchors[id].exec(text)?.[1];
  if (id !== "D01" && !organization) throw new Error("Missing redaction anchor");
  return (original: string) => {
    const clean = original
      .replace(/https?:\/\/\S+/gi, "[link]")
      .replace(/\S+@\S+\.\w+/g, "[contact]");
    if (!organization) return clean;
    return clean.replaceAll(organization, "[employer]")
      .replace("[employer] System", "[employer]")
      .replace(/^.+? \[employer\], US – .+$/, "[employer], US")
      .replace(/Research, [^,]+, [^,]+, and more\./, "Research, [product features], and more.");
  };
}

function context(entry: Evidence) {
  const { purpose, jurisdiction, horizon, employer } = entry.scope;
  return {
    state: entry.state,
    as_of: entry.as_of,
    scope: { purpose, jurisdiction, horizon, employer: employer === "General question only" ? employer : undefined },
  };
}

// Select evidence by the visible questions on each form. Retain provenance
// boundaries such as current residence, supervised training and self-report.
function evidence(id: Form, profile: Profile): unknown[] {
  const confirmed = profile.facts.filter(f => f.state === "confirmed");
  const result: unknown[] = [];
  for (const f of confirmed) {
    const location = id !== "D05" && ["city", "state"].includes(f.field)
      && (f.scope.purpose === "Current residence" || id === "D01");
    const sponsorship = (id === "D31" || id === "D03") && ["sponsor_now", "sponsor_future"].includes(f.field);
    const authorization = id === "D31" && f.field === "work_auth";
    if (location || sponsorship || authorization) {
      result.push({ field: f.field, value: f.value, ...context(f) });
    }
    if (id === "D31" && f.field === "edu_description") {
      const value = String(f.value)
        .replace(/, [^,]+ College,/, ", [school],")
        .replace(/placement at [^\n]+/, "placement at [hospital]");
      result.push({ field: f.field, value, ...context(f) });
    }
  }

  if (id === "D04" || id === "D05") {
    for (const title of confirmed.filter(f => f.field === "job_title")) {
      const work = confirmed.filter(f => f.record === title.record);
      const get = (field: string) => work.find(f => f.field === field)?.value;
      if (id === "D04" && !get("current_job")) continue;
      result.push({
        field: "employment", title: title.value, from: get("job_start"), to: get("job_end"),
        current: get("current_job"), description: get("job_description"),
        state: title.state, as_of: title.as_of,
      });
    }
  }
  for (const r of profile.role_evidence) {
    if (r.state !== "confirmed") continue;
    const credential = id === "D31" && r.type === "credential";
    const skill = id === "D05" && r.type === "self_report" && ["cycle counts", "staff scheduling"].includes(r.subject);
    if (credential || skill) {
      const { claim, from, to } = r.value;
      result.push({ field: r.type, subject: r.subject, claim, from, to, ...context(r) });
    }
  }
  return result;
}

// Repeated site boilerplate unrelated to any open question. Keep the
// control-specific disclosure, consent, accessibility and authorship terms.
const generalNotices = [
  "This website uses cookies",
  "[employer] is an equal opportunity employer.",
  "[employer] provides reasonable accommodations",
  "Applicants who need an accommodation",
];

function describe(observation: Observation, redact: (text: string) => string) {
  const { step, wording, instructions, required, applicability, condition, kind, choices } = observation;
  return {
    required: required === "required",
    step,
    wording: redact(wording),
    help: instructions
      .map(i => ({ kind: i.kind, text: redact(i.text) }))
      .filter(i => i.kind !== "notice" || !generalNotices.some(prefix => i.text.startsWith(prefix))),
    applicability,
    condition: condition && {
      parent_id: condition.parent_id,
      wording: redact(condition.wording),
      option_ids: condition.option_ids,
    },
    widget: kind,
    coverage: choices.coverage,
    options: choices.options.map(o => ({ id: o.id, label: redact(o.label) })),
  };
}

export function visible(id: string) {
  const key = forms.find(form => form === id);
  if (!key) throw new Error("Unknown development form");
  const input = pinned(`inputs/${key}`, pins[key][0]);
  const decisions = pinned(`outputs/A-${key}`, pins[key][1]);
  const { form, candidate }: Input = JSON.parse(input.toString("utf8"));
  const prior: PassA = JSON.parse(decisions.toString("utf8"));
  if (form.form_id !== key || prior.form_id !== key || form.revision !== prior.form_revision
    || candidate.profile_id !== prior.profile_id || candidate.revision !== prior.profile_revision
    || form.controls.length !== prior.decisions.length) {
    throw new Error("Development revision or inventory mismatch");
  }

  const open = form.controls.flatMap(({ id: control, observation }, index) => {
    const previous = prior.decisions[index];
    if (!previous || previous.control_id !== control) throw new Error("Mismatched pass A control");
    const { action, reason } = previous;
    if (action === "answer" || reason === "inactive") return [];
    return [{ id: `${key}-${String(index + 1).padStart(3, "0")}`, control, observation, action, reason }];
  });
  const redact = redactor(key, open.map(row => row.observation));
  return {
    form: key,
    formRevision: form.revision,
    profile: candidate.profile_id,
    profileRevision: candidate.revision,
    controls: open.map(({ observation, ...row }) => ({ ...row, ...describe(observation, redact) })),
    facts: evidence(key, candidate),
  };
}
