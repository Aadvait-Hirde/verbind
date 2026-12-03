import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { arch, cpus, platform } from "node:os";

const app = new URL(process.env.VERBIND_SMOKE_URL ?? "http://localhost:3000");
const cdp = process.env.VERBIND_BENCH_CDP ?? "http://127.0.0.1:9335";
const agent = process.env.VERBIND_BENCH_AGENT ?? "http://travel:8091/airline/nlip";
const count = Number(process.env.VERBIND_CANVAS_NODES ?? 100);
assert(Number.isInteger(count) && count > 0 && count <= 100);
const email = `canvas-${randomUUID()}@example.com`;
const login = await fetch(new URL("/api/auth/sign-up/email", app), {
  method: "POST", headers: { Origin: app.origin, "Content-Type": "application/json" },
  body: JSON.stringify({ name: "Canvas benchmark", email, password: "Disposable-canvas-test!123" }),
});
assert.ok(login.ok, `Cannot create isolated user: ${login.status}`);
const cookies = login.headers.getSetCookie().map((entry) => entry.split(";")[0]);
const headers = { Origin: app.origin, Cookie: cookies.join("; "), "Content-Type": "application/json" };
const snapshot = await fetch(new URL("/api/v1/workspace", app), { headers }).then((response) => response.json());
assert.ok(snapshot.activeId);
for (let index = 0; index < count; index += 10) {
  await Promise.all(Array.from({ length: Math.min(10, count - index) }, async (_, offset) => {
    const url = new URL(`${agent.replace(/\/$/, "")}/benchmark-${index + offset}`);
    const response = await fetch(new URL("/api/v1/workspace", app), {
      method: "POST", headers, body: JSON.stringify({
        type: "agent.connect", sessionId: snapshot.activeId, url: url.href,
        manifest: { name: `Agent ${index + offset + 1}`, formats: ["text", "structured"] },
      }),
    });
    assert.ok(response.ok, `Could not seed agent ${index + offset + 1}: ${await response.text()}`);
  }));
}

const target = await fetch(`${cdp}/json/new?about:blank`, { method: "PUT" }).then((response) => response.json());
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let counter = 0;
const pending = new Map();
socket.onmessage = ({ data }) => {
  const response = JSON.parse(data);
  if (!response.id) return;
  const call = pending.get(response.id);
  pending.delete(response.id);
  if (response.error) call.reject(new Error(response.error.message));
  else call.resolve(response.result);
};
function send(method, params = {}) {
  const id = ++counter;
  return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
}
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

try {
  await send("Page.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });
  for (const cookie of cookies) {
    const position = cookie.indexOf("=");
    await send("Network.setCookie", { name: cookie.slice(0, position), value: cookie.slice(position + 1), url: app.origin, httpOnly: true });
  }
  await send("Page.navigate", { url: new URL("/workspace", app).href });
  let point;
  for (let attempt = 0; attempt < 180 && !point; attempt++) {
    point = await evaluate(`(() => {
      const canvas = document.querySelector('.flow-canvas')?.getBoundingClientRect();
      if (!canvas) return null;
      return [...document.querySelectorAll('.react-flow__node .agent-card-head h2')].map((node) => node.getBoundingClientRect())
        .filter((rect) => rect.top > canvas.top + 8 && rect.bottom < canvas.bottom - 30 && rect.left > canvas.left && rect.right < canvas.right - 20)
        .map(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))[0] || null;
    })()`);
    if (!point) await sleep(100);
  }
  assert.ok(point, "Find a rendered agent before measuring frames.");
  await evaluate(`window.verbindFrameTimes = []; window.verbindMeasuring = true; requestAnimationFrame(function tick(now) {
    if (!window.verbindMeasuring) return;
    window.verbindFrameTimes.push(now);
    requestAnimationFrame(tick);
  }); true`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", buttons: 1, clickCount: 1 });
  for (let step = 0; step < 120; step++) {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x + Math.sin(step / 14) * 42, y: point.y + Math.cos(step / 16) * 32, button: "left", buttons: 1 });
    await sleep(16);
  }
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", buttons: 0 });
  const intervals = await evaluate(`window.verbindMeasuring = false; window.verbindFrameTimes.slice(1).map((time, index) => time - window.verbindFrameTimes[index]);`);
  assert.ok(intervals.length > 20, "Collect enough rendered frames.");
  const sorted = [...intervals].sort((a, b) => a - b);
  console.log(JSON.stringify({ nodes: count, viewport: [1440, 960], hardware: { platform: platform(), arch: arch(), cpu: cpus()[0]?.model },
    frames: intervals.length, p95FrameMs: sorted[Math.ceil(sorted.length * .95) - 1], intervals,
  }, null, 2));
} finally { socket.close(); }
