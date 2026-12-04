import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
const origin = new URL(process.env.VERBIND_SMOKE_URL ?? "http://localhost:3000").origin;
const cdp = process.env.VERBIND_BENCH_CDP ?? "http://127.0.0.1:9335";
const dir = process.env.VERBIND_TEST_EVIDENCE ?? ".verbind/evidence";
await mkdir(dir, { recursive: true });
const target = await fetch(`${cdp}/json/new?about:blank`, { method: "PUT" }).then((response) => response.json());
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
socket.onclose = () => { for (const { reject } of pending.values()) reject(new Error("Chrome debugging connection closed")); };
let index = 0;
const pending = new Map();
const errors = [];
socket.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.id) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(message.error);
    else resolve(message.result);
  } else if (message.method === "Runtime.exceptionThrown") {
    errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
  }
};
function send(method, params = {}) {
  const id = ++index;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function run(expression) {
  const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}
async function until(expression) {
  for (let tries = 0; tries < 240; tries++) {
    try { if (await run(expression)) return; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw Error("Timed out: " + expression + " at " + await run("location.href") + "\n" + await run("document.body.innerText.slice(-1800)") + "\n" + errors.join("\n"));
}
async function navigate(path) {
  const response = await send("Page.navigate", { url: origin + path });
  if (response.errorText) throw Error(response.errorText);
  await until(`location.pathname === ${JSON.stringify(path)} && document.readyState === "complete" && !!document.querySelector("h1")`);
  await run("document.fonts.ready.then(() => true)");
  await new Promise((resolve) => setTimeout(resolve, 200));
}
async function click(label, selector = "button,a", last = false) {
  const match = `[...document.querySelectorAll(${JSON.stringify(selector)})].filter(el => el.getClientRects().length && !el.disabled && (el.getAttribute("aria-label") === ${JSON.stringify(label)} || (el.textContent.trim().replace(/\\s+/g, " ") === ${JSON.stringify(label)} || el.innerText.trim().replace(/\\s+/g, " ") === ${JSON.stringify(label)})))`;
  await until(match + ".length");
  await run(`${match}.at(${last ? -1 : 0}).click()`);
}
async function selectOption(index, label) {
  await run(`(() => {
    const field = document.querySelectorAll('dialog[open] select')[${index}];
    const option = [...field.options].find((entry) => entry.text === ${JSON.stringify(label)});
    if (!option) throw new Error('Select option is missing.');
    field.value = option.value;
    field.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
}
async function screen(name, full = false) {
  if (full) await run(`(async () => { await Promise.all([...document.images].map(img => {img.loading="eager"; return img.decode().catch(() => {}); })); return true; })()`);
  const size = full ? (await send("Page.getLayoutMetrics")).cssContentSize : undefined;
  const options = size ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 } } : {};
  const { data } = await send("Page.captureScreenshot", { format: "png", ...options });
  await writeFile(`${dir}/${name}.png`, Buffer.from(data, "base64"));
  assert(await run("document.documentElement.scrollWidth <= innerWidth + 1"), name + " has viewport overflow");
}
const hasText = (text) => `document.body.innerText.includes(${JSON.stringify(text)})`;

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });
await navigate("/");
await until("document.querySelector('.brand img').naturalWidth > 0");
assert(await run("!!document.querySelector('.hero-pass-qr svg') && document.querySelector('.hero-transit-map').innerText.includes('37 min')"));
await screen("landing-desktop");
await run("document.querySelector('.landing-exchange').scrollIntoView({behavior:'instant'})");
await until("document.querySelector('.exchange-beam linearGradient') && document.querySelector('.exchange-title').dataset.reactBitsFade === 'visible'");
const beamStart = await run("document.querySelector('.exchange-beam linearGradient').getAttribute('x1')");
await until(`document.querySelector('.exchange-beam linearGradient').getAttribute('x1') !== ${JSON.stringify(beamStart)}`);
await navigate("/sign-in");
await screen("magic-link-form");
await navigate("/demo");
await until(hasText("United Airlines") + " && " + hasText("Allianz Travel") + " && " + hasText("UA 2611"));
await screen("demo-sample-desktop");
await click("Start the travel demoExplore with a synthetic receipt.");
await until(hasText("Review your"));
await until(hasText("VD 2611"));
await screen("demo-consent-desktop");
await click("Deny");
await until(hasText("Transfer denied."));
await click("Request a fresh receipt");
await until(hasText("Allow once and send"));
await click("Allow once and send");
await until(hasText("Claim decision"));
await click("Open Workbench", "button");
await until(hasText("Travel Disruption") + " && " + hasText("Airline Ops"));
await until("document.querySelector('.brand img').naturalWidth > 0");
await screen("workbench-desktop");
await click("Wire Inspector", ".tabs a");
await until(hasText("Travel Claims → Client"));
await click("Travel Claims → Client", ".workspace-table button");
await until(hasText("Packet Details"));
await click("Validation");
await until(hasText("passed validation"));
await click("Close dialog");
await click("Pause Capture");
await until(hasText("Capture paused"));
await click("Resume capture");
await click("Canvas", ".tabs a");
await until(hasText("Travel Claims"));
await click("Add Route");
await selectOption(0, "Airline Ops");
await selectOption(1, "Travel Claims");
await selectOption(2, "structured");
await click("Save Route");
await until("!!document.querySelector('.react-flow__edge')");
await navigate("/workspace");
await until("!!document.querySelector('.react-flow__edge')");
const graphRevision = "fetch('/api/v1/workspace').then(response => response.json()).then(({ sessions, activeId }) => sessions.find(({ id }) => id === activeId).graphRevision)";
const previousRevision = await run(graphRevision);
await click("Arrange");
await until(`${graphRevision}.then(revision => revision > ${previousRevision})`);
await click("Fit agents");
await click("Overview map");
await until("!!document.querySelector('.react-flow__minimap')");
await screen("workbench-routes-desktop");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await navigate("/");
await screen("landing-mobile");
await navigate("/workspace");
await until("!!document.querySelector('.agent-list')");
await click("Canvas", ".canvas-display button");
await until("!!document.querySelector('.flow-canvas')");
await click("List", ".canvas-display button");
await until("!!document.querySelector('.agent-list')");
await screen("workbench-mobile");
await run(`[...document.querySelectorAll(".agent-list article")].find(card => card.querySelector("h2")?.textContent === "Travel Claims").querySelector("button:last-child").click()`);
await until(hasText("Rendered"));
await click("Claim decision.pdf");
await until(hasText("Travel Claims - Demo"));
await run("Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {})))");
await screen("attachment-mobile");
await click("Close dialog");
await navigate("/workspace/wire");
await until(hasText("Travel Claims → Client"));
await screen("wire-mobile");
await navigate("/workspace/sessions");
await click("Delete session");
await until("document.querySelector('dialog[open] h2')?.textContent.startsWith('Delete Travel Disruption')");
await click("Delete session", "dialog[open] button");
await until(hasText("No session selected"));
assert.deepEqual(errors, []);
console.log("PASS Chromium landing and animations, SMTP form, demo approval and denial, canvas controls, wire inspection, mobile PDF, and session deletion");
socket.close();
