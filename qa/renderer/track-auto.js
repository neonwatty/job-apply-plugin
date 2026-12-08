// This adapter is only used by the packaged fictional Greenhouse fixture.
const reasons = {
  auto_off: "Auto-submit is off. This draft stays at Review.",
  unselected_track: "This Job Track is outside the selected scope.",
  fresh_consent_required: "Fresh consent is required. This draft stays at Review.",
  ineligible_track: "This job no longer qualifies for its Job Track.",
  scope_changed: "The Auto-submit setting, Job Track, or job changed.",
  review_changed: "The draft or attachment changed after Review.",
  duplicate: "This job already has an application.",
  verify_previous: "Verify the previous submission before continuing.",
  manual_in_progress: "Waiting for the manual submission check.",
  verify_manual_submission: "Verify the manual submission before continuing.",
  claim_expired: "The internal claim expired.",
  activation_expired: "The activation expired before sending. No application was submitted.",
  claim_unavailable: "The internal claim is no longer available.",
};

async function request(action, packet) {
  const response = await fetch(`/__qa/track-auto/${action}`, {
    method: "POST", redirect: "error",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(packet),
  });
  if (!response.ok) throw new Error("Track Auto-submit request failed");
  return response.json();
}

function readControls(form, controls) {
  return controls.map(control => {
    const element = form.elements.namedItem(control.id);
    const value = control.role === "file" ? [...element.files]
      : control.role === "checkbox" ? [element.checked] : [element.value];
    const structure = [element.name, element.id, element.type, element.disabled, element.required,
      [...element.labels].map(label => label.textContent),
      element.options ? [...element.options].map(option => [option.value, option.label, option.disabled]) : []];
    return { element, value, structure: JSON.stringify(structure) };
  });
}

export async function beginTrackAutoReview(form, step, finalAction, continueButton, resumeName, recordReview) {
  if (location.href !== location.origin + "/" || !finalAction?.enabled || !finalAction.tripwire
    || form.action !== location.href || form.method !== "get" || form.target !== "")
    throw new Error("The fictional destination or final control is unavailable");
  const prepared = readControls(form, step.controls);
  const elements = [...form.elements];
  const destination = [form.action, form.method, form.target];
  const file = prepared.find((_, index) => step.controls[index].kind === "resume.file")?.value[0];
  if (!file || file.name !== resumeName) return false;
  const proof = crypto.randomUUID(), url = location.href;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > 4096) return false;
  const upload = await request("upload", { proof, name: file.name, bytes: btoa(String.fromCharCode(...bytes)) }).catch(() => null);
  if (upload?.status !== "attachment_verified") return false;
  await recordReview();

  const button = document.createElement("button"), notice = document.createElement("p");
  button.type = "button";
  button.id = finalAction.id;
  button.textContent = finalAction.label;
  button.disabled = true;
  notice.setAttribute("role", "status");
  notice.textContent = "Ready for Track Auto-submit.";
  continueButton.hidden = true;
  form.append(button, notice);
  let permit;
  let activation;
  button.addEventListener("click", () => {
    if (!permit || Date.now() >= permit.deadline) return;
    const ticket = permit.ticket;
    permit = null;
    button.disabled = true;
    activation = request("finish", { ticket, result: "activated" });
  });

  const unchanged = () => {
    if (location.href !== url || !form.isConnected || button.form !== form || button.type !== "button"
      || button.textContent !== finalAction.label || button.id !== finalAction.id || !button.disabled
      || [form.action, form.method, form.target].some((value, index) => value !== destination[index])) return false;
    const currentElements = [...form.elements];
    if (currentElements.length !== elements.length + 1 || currentElements.at(-1) !== button
      || elements.some((element, index) => element !== currentElements[index])) return false;
    const current = readControls(form, step.controls);
    return current.every(({ element, value, structure }, index) => {
      const before = prepared[index];
      return element === before.element && structure === before.structure && value.length === before.value.length
        && value.every((entry, offset) => entry === before.value[offset]);
    });
  };
  function showOutcome(result) {
    if (result.status === "confirmed_submitted") {
      notice.textContent = "Fictional application submitted.";
      return true;
    }
    if (result.status === "submission_uncertain") {
      notice.textContent = "Verify submission status.";
      return true;
    }
    if (result.reason) notice.textContent = reasons[result.reason] ?? "Waiting for Track Auto-submit.";
    return result.status === "stopped";
  }

  async function activate(armed) {
    if (Date.now() >= armed.deadline) throw new Error("The fictional claim expired");
    let matches = false;
    try { matches = unchanged(); } catch { /* A missing control also invalidates the draft. */ }
    if (!matches) {
      await request("finish", { ticket: armed.ticket, result: "changed" });
      return;
    }
    permit = armed;
    button.disabled = false;
    button.click();
    button.disabled = true;
    if (!activation) throw new Error("The fictional action did not activate");
    await activation;
  }

  async function poll(observeOnly) {
    const result = await request(observeOnly ? "status" : "claim", { proof });
    if (showOutcome(result)) return;
    // Only a current, unclaimed review can resume after a transport error.
    if (observeOnly && !activation && result.status === "review_pending") observeOnly = false;
    if (!observeOnly && result.status === "claimed") {
      const armed = await request("activate", { proof, claimId: result.claimId });
      if (armed.status === "armed") {
        observeOnly = true;
        await activate(armed);
      } else if (showOutcome(armed)) {
        return;
      }
    }
    if (form.isConnected) setTimeout(() => run(observeOnly), 400);
  }
  function run(observeOnly = false) {
    void poll(observeOnly).catch(() => {
      button.disabled = true;
      notice.textContent = "Checking submission status.";
      if (form.isConnected) setTimeout(() => run(true), 400);
    });
  }
  setTimeout(run, 0);
  return true;
}
