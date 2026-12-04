import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const app = process.env.VERBIND_SMOKE_URL ?? "http://localhost:3000";
const webhook = process.env.VERBIND_SMOKE_WEBHOOK ?? "http://travel:8091/claims";
const envelope = (content, format = "structured") => ({ Format: format, Subformat: format === "text" ? "English" : "json", Content: content });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function client() {
  const cookies = new Map();
  let workspaceId;
  const workspaceHeader = () => workspaceId ? { "X-Verbind-Workspace": workspaceId } : {};
  async function request(path, body, expected = [200, 202]) {
    const response = await fetch(new URL(path, app), {
      method: body === undefined ? "GET" : "POST", redirect: "manual",
      headers: { ...workspaceHeader(), Origin: new URL(app).origin, ...(body ? { "Content-Type": "application/json" } : {}), Cookie: [...cookies.values()].join("; ") },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0];
      cookies.set(pair.split("=")[0], pair);
    }
    const rawBody = response.headers.get("content-type")?.includes("application/json") ? await response.text() : "";
    const data = rawBody ? JSON.parse(rawBody) : null;
    assert.ok(expected.includes(response.status), `${path}: expected ${expected}, got ${response.status} ${JSON.stringify(data)}`);
    return { response, data };
  }
  return {
    request,
    selectWorkspace(id) { workspaceId = id; },
    async upload(document, name) {
      const form = new FormData();
      form.set("file", document, name);
      const response = await fetch(new URL("/api/v1/artifacts", app), { method: "POST", body: form,
        headers: { ...workspaceHeader(), Origin: new URL(app).origin, Cookie: [...cookies.values()].join("; ") } });
      const result = await response.json();
      assert.equal(response.status, 200, JSON.stringify(result));
      return result;
    },
    async command(body, expected) { return (await request("/api/v1/workspace", body, expected)).data; },
    async snapshot(session) { return (await request(`/api/v1/workspace${session ? `?session=${session}` : ""}`)).data; },
    async result(sessionId, runId) {
      const deadline = Date.now() + 65_000;
      while (Date.now() < deadline) {
        const state = await this.snapshot(sessionId);
        const session = state.sessions.find(({ id }) => id === sessionId);
        const run = session.runs.find(({ id }) => id === runId);
        if (run?.status === "succeeded") return session.results.find((item) => item.runId === runId);
        if (run && ["failed", "cancelled", "delivery_unknown"].includes(run.status)) throw new Error(run.error ?? run.status);
        await sleep(250);
      }
      throw new Error(`Run ${runId} timed out`);
    },
  };
}

const guest = client();
const other = client();
const first = await guest.command({ type: "demo", commandId: randomUUID() });
const otherDemo = await other.command({ type: "demo", commandId: randomUUID() });
const receipt = await guest.result(first.sessionId, first.runId);
assert.equal(receipt.parts[0].Content.flight, "VD 2611");
await other.request(`/api/v1/workspace?session=${first.sessionId}`, undefined, [404]);
const makeProposal = (result) => guest.command({ type: "transfer.propose", sessionId: first.sessionId, messageId: result.id, destinationId: first.demo.destinationId, position: 0 });

const denied = (await makeProposal(receipt)).proposal;
const decide = (proposal, decision, expected) => guest.command({ type: "transfer.decide", sessionId: first.sessionId,
  proposalId: proposal.id, digest: proposal.digest, decision }, expected);
await decide({ ...denied, digest: "0".repeat(64) }, "once", [409]);
const denial = await decide(denied, "deny");
assert.equal(denial.runId, undefined);
const otherAttempt = await other.command({ type: "transfer.decide", sessionId: first.sessionId, proposalId: denied.id, digest: denied.digest, decision: "once" }, [404]);
assert.ok(otherAttempt.error);
const graph = (await guest.snapshot(first.sessionId)).sessions[0];
assert.equal(graph.runs.filter(({ endpointId }) => endpointId === first.demo.destinationId).length, 0);
const route = { type: "route.create", sessionId: first.sessionId, sourceId: first.demo.receiptId, destinationId: first.demo.destinationId,
  format: "structured", revision: graph.graphRevision };
await guest.command({ ...route, format: "binary" }, [422]);
await guest.command(route);
await guest.command(route, [409]);
const routed = (await guest.snapshot(first.sessionId)).sessions[0];
const arrangement = { type: "canvas.layout", sessionId: first.sessionId, revision: routed.graphRevision,
  positions: routed.nodes.map(({ endpointId }, index) => ({ endpointId, x: 280 * index, y: 36 })) };
await other.command(arrangement, [404]);
await guest.command(arrangement);
await guest.command(arrangement, [409]);
const arranged = (await guest.snapshot(first.sessionId)).sessions[0];
for (const position of arrangement.positions) {
  const saved = arranged.nodes.find(({ endpointId }) => endpointId === position.endpointId);
  assert.deepEqual({ endpointId: saved?.endpointId, x: saved?.x, y: saved?.y }, position);
}
const second = await guest.command({ type: "demo", commandId: randomUUID() });
const fresh = await guest.result(second.sessionId, second.runId);
let approved;
for (let turn = 0; turn < 40 && !approved; turn++) {
  const session = (await guest.snapshot(first.sessionId)).sessions[0];
  assert.equal(session.runs.filter(({ endpointId }) => endpointId === first.demo.destinationId).length, 0);
  approved = session.proposals.find(({ sourceMessageId, edgeId, status }) => sourceMessageId === fresh.id && edgeId === session.edges[0]?.id && status === "pending");
  if (!approved) await sleep(250);
}
assert.ok(approved, "A matching saved route produces a proposal and does not dispatch a run.");
const [firstDecision, retryDecision] = await Promise.all([decide(approved, "session"), decide(approved, "session")]);
assert.equal(firstDecision.runId, retryDecision.runId);
const claim = await guest.result(first.sessionId, firstDecision.runId);
assert.equal(claim.parts[0].Content.status, "approved");
const attachment = claim.parts[1].artifact.id;
const pdf = await guest.request(`/api/v1/artifacts/${attachment}`);
assert.equal(pdf.response.headers.get("content-type"), "application/pdf");
assert.match(Buffer.from(await pdf.response.arrayBuffer()).toString(), /^%PDF/);
await other.request(`/api/v1/artifacts/${attachment}`, undefined, [404]);
const before = (await guest.snapshot(first.sessionId)).sessions[0];
assert.ok(before.activity.some(({ status }) => status === "Denied"));
assert.equal(before.runs.filter(({ endpointId }) => endpointId === first.demo.destinationId).length, 1);
assert.ok(before.packets.some(({ runId, valid }) => runId === firstDecision.runId && valid));
assert.ok(before.packets.some(({ transport, valid }) => ["WebSocket", "AMQP"].includes(transport) && valid));
const third = await guest.command({ type: "demo", commandId: randomUUID() });
const covered = (await makeProposal(await guest.result(third.sessionId, third.runId))).proposal;
assert.equal(covered.covered, true);
await guest.command({ type: "grant.revoke", sessionId: first.sessionId, grantId: before.grants[0].id });
await decide(covered, "grant", [409]);
const after = (await guest.snapshot(first.sessionId)).sessions[0];
await guest.command({ type: "route.remove", sessionId: first.sessionId, edgeId: after.edges[0].id, revision: after.graphRevision });
assert.deepEqual((await guest.snapshot(first.sessionId)).sessions[0].edges, []);
assert.notEqual(otherDemo.sessionId, first.sessionId);
console.log("PASS isolated sessions, route validation and persistence, consent denial, exact approval, idempotency, revocation, PDF and packet access");

if (process.env.VERBIND_SMOKE_GUEST_ONLY === "1") process.exit(0);
const account = client();
await account.request("/api/auth/sign-up/email", { name: "Isolated smoke runner", email: `smoke-${randomUUID()}@example.com`, password: "Disposable-test-password!123" });
const ws = await account.snapshot();
assert.ok(ws.id);
const workspaceSetup = { type: "workspace.configure", mode: "initial", commandId: randomUUID(), name: "Personal test space", kind: "personal", description: "Initial onboarding" };
assert.equal((await account.command(workspaceSetup)).workspaceId, ws.id);
const logo = { mime: "image/png", data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j/WQAAAAASUVORK5CYII=" };
const newSpace = { ...workspaceSetup, mode: "new", kind: "organization", commandId: randomUUID(), name: "Smoke organization", logo };
const { workspaceId } = await account.command(newSpace);
assert.equal((await account.command(newSpace)).workspaceId, workspaceId);
account.selectWorkspace(workspaceId);
const organization = await account.snapshot();
assert.equal(organization.spaces.length, 2);
assert.notEqual(organization.activeId, ws.activeId);
await account.request(`/api/v1/workspace?session=${ws.activeId}`, undefined, [404]);
const organizationProfile = organization.spaces.find(({ id }) => id === workspaceId);
assert.equal(organizationProfile.kind, "organization");
assert.equal(organizationProfile.role, "owner");
const uploadedLogo = await account.request(organizationProfile.logoUrl);
assert.equal(await uploadedLogo.response.arrayBuffer().then((bytes) => Buffer.from(bytes).toString("base64")), logo.data);
await other.request(organizationProfile.logoUrl, undefined, [404]);
await account.command({ ...workspaceSetup, mode: "edit", kind: "organization", name: "Renamed organization", logo: null });
assert.equal((await account.snapshot()).spaces.find(({ id }) => id === workspaceId).name, "Renamed organization");
await account.request(organizationProfile.logoUrl, undefined, [404]);
const disposableSession = organization.activeId;
await account.command({ type: "session.end", sessionId: disposableSession });
const replacement = (await account.command({ type: "session.delete", sessionId: disposableSession })).sessionId;
assert.notEqual(replacement, disposableSession);
await account.request(`/api/v1/workspace?session=${disposableSession}`, undefined, [404]);
assert.deepEqual((await account.snapshot()).sessions.map(({ id }) => id), [replacement]);
account.selectWorkspace(ws.id);
assert.equal((await account.snapshot()).activeId, ws.activeId);
await account.command({ type: "session.delete", sessionId: replacement }, [404]);
console.log("PASS personal workspace setup, organization membership, isolated sessions, logo access and removal");
console.log("PASS session deletion, workspace authorization, and empty-workspace replacement");
const reference = await account.upload(new Blob(["A delayed flight traveler can visit the service desk for a meal voucher."], { type: "text/plain" }), "travel-reference.txt");
assert.equal(reference.name, "travel-reference.txt");
await other.request(`/api/v1/artifacts/${reference.id}`, undefined, [404]);
if (process.env.VERBIND_SMOKE_MAILPIT) {
  const mailbox = process.env.VERBIND_SMOKE_MAILPIT;
  const email = `magic-${randomUUID()}@example.com`;
  const magic = client();
  await magic.request("/api/auth/sign-in/magic-link", { email, callbackURL: "/workspace", newUserCallbackURL: "/workspace" });
  let url;
  for (let attempt = 0; attempt < 30 && !url; attempt++) {
    const found = await fetch(`${mailbox}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`).then((response) => response.json());
    const messageId = found.messages?.[0]?.ID;
    if (messageId) {
      const message = await fetch(`${mailbox}/api/v1/message/${messageId}`).then((response) => response.json());
      url = message.Text?.match(/https?:\/\/[^\s<>]+/)?.[0];
    }
    if (!url) await sleep(250);
  }
  assert.ok(url, "A magic link was delivered to Mailpit.");
  assert.equal(new URL(url).origin, new URL(app).origin);
  await magic.request(new URL(url).pathname + new URL(url).search, undefined, [200, 302, 303]);
  assert.ok((await magic.snapshot()).id);
  console.log("PASS magic-link issuance, SMTP delivery, verification, and account workspace");
}
async function exerciseTransport(url, manifest, expectedContent) {
  await account.command({ type: "agent.connect", sessionId: ws.activeId, url, manifest });
  const session = (await account.snapshot(ws.activeId)).sessions.find(({ id }) => id === ws.activeId);
  const endpoint = session.agents.find((agent) => agent.url === url || manifest?.address && agent.transport === "AMQP" && agent.url.endsWith("/text") === Boolean(manifest.textFrames));
  assert.ok(endpoint);
  const run = await account.command({ type: "run.create", sessionId: ws.activeId, endpointId: endpoint.id, commandId: randomUUID(), envelope: envelope("Transit status", "text") });
  const result = await account.result(ws.activeId, run.runId);
  assert.ok(JSON.stringify(result.parts[0].Content).includes(expectedContent));
}
if (process.env.VERBIND_SMOKE_AMQP === "1") {
  await exerciseTransport("amqp://configured-broker", { address: "/queue/verbind.transit", formats: ["text", "structured", "location"] }, "Metro Transit");
  await exerciseTransport("amqp://configured-broker", { address: "/queue/verbind.transit", formats: ["text", "structured", "location"], textFrames: true }, "Metro Transit");
  console.log("PASS RabbitMQ AMQP 1.0 native and JSON requests with correlated responses");
}
if (process.env.VERBIND_SMOKE_WSS_TEXT) {
  await exerciseTransport(process.env.VERBIND_SMOKE_WSS_TEXT, { formats: ["text", "structured"], textFrames: true }, "Metro Transit");
  console.log("PASS WebSocket JSON text fallback");
}
if (process.env.VERBIND_SMOKE_HTTPS) {
  await exerciseTransport(process.env.VERBIND_SMOKE_HTTPS, { formats: ["text", "structured"] }, "VD 2611");
  console.log("PASS HTTPS transport through certificate validation");
}
const draft = { name: `Claims gateway ${randomUUID().slice(0, 8)}`, kind: "REST Gateway", formats: ["structured"], method: "POST", target: webhook,
  mappings: [
    { direction: "Response", source: "$.decision", destination: "$.content" },
    { direction: "Response", source: "$.attachments", destination: "$.Submessages" },
  ] };
const sample = envelope({ flight: "VD 2611", delayMinutes: 135 });
const saved = (await account.command({ type: "studio.save", config: draft })).deployment;
await account.command({ type: "studio.publish", id: saved.id, revision: saved.revision }, [409]);
const check = await account.command({ type: "studio.test", id: saved.id, revision: saved.revision, envelope: sample });
assert.equal(check.output.Content.status, "approved");
const publish = await account.command({ type: "studio.publish", id: saved.id, revision: saved.revision });
assert.ok(publish.token);
const deployed = (await account.snapshot()).deployments.find(({ id }) => id === saved.id);
async function invoke(target, token, message = sample, expected = 200) {
  const response = await fetch(target, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(message) });
  const body = await response.json();
  assert.equal(response.status, expected, JSON.stringify(body));
  return body;
}
assert.equal((await invoke(deployed.url, publish.token)).Content.amount, 150);
await account.command({ type: "studio.pause", id: saved.id, paused: true });
await invoke(deployed.url, publish.token, sample, 409);
await account.command({ type: "studio.pause", id: saved.id, paused: false });
const revision = (await account.command({ type: "studio.save", config: { ...draft, id: saved.id, revision: saved.revision, mappings: [] } })).deployment;
await account.command({ type: "studio.test", id: saved.id, revision: revision.revision, envelope: sample });
await account.command({ type: "studio.publish", id: saved.id, revision: revision.revision });
assert.equal((await invoke(deployed.url, publish.token)).Content.decision.amount, 150);
await account.command({ type: "studio.rollback", id: saved.id, release: 1 });
assert.equal((await invoke(deployed.url, publish.token)).Content.amount, 150);
const rotated = await account.command({ type: "studio.token", id: saved.id });
await invoke(deployed.url, publish.token, sample, 401);
assert.equal((await invoke(deployed.url, rotated.token)).Content.amount, 150);
console.log("PASS live REST Gateway, mandatory tests, publish, pause/resume, immutable revision rollback and token rotation");

if (process.env.VERBIND_SMOKE_MODEL === "1") {
  const hosted = (await account.command({ type: "studio.save", config: {
    name: `Hosted agent ${randomUUID().slice(0, 8)}`, kind: "Hosted Agent", formats: ["text"], provider: "SmolLM2",
    instructions: "You are a travel assistant. Answer the question with a single short sentence.", referenceIds: [reference.id],
  } })).deployment;
  const question = envelope("We are waiting for a delayed flight. Suggest one thing to do.", "text");
  const tested = await account.command({ type: "studio.test", id: hosted.id, revision: hosted.revision, envelope: question });
  assert.ok(tested.output.Content.trim());
  assert.ok(tested.references.some((excerpt) => excerpt.includes("meal voucher")));
  const published = await account.command({ type: "studio.publish", id: hosted.id, revision: hosted.revision });
  const live = (await account.snapshot()).deployments.find(({ id }) => id === hosted.id);
  const response = await invoke(live.url, published.token, question);
  assert.equal(response.Format, "text");
  assert.ok(response.Content.trim());
  console.log("PASS hosted model test, publication and independent NLIP invocation");
  if (process.env.VERBIND_SMOKE_QWEN === "1") {
    const replacement = (await account.command({ type: "studio.save", config: {
      id: hosted.id, revision: hosted.revision, name: hosted.name, kind: "Hosted Agent", formats: ["text"],
      provider: "Qwen2.5", instructions: "You are a travel assistant. Respond in one short sentence.",
    } })).deployment;
    await account.command({ type: "studio.test", id: hosted.id, revision: replacement.revision, envelope: question });
    await account.command({ type: "studio.publish", id: hosted.id, revision: replacement.revision });
    assert.ok((await invoke(live.url, published.token, question)).Content.trim());
    console.log("PASS model swap behind the same published NLIP endpoint and token");
  }
}
