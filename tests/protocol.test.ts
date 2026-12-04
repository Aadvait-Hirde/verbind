import assert from "node:assert/strict";
import { test } from "node:test";
import { decode, encode } from "cborg";
import rhea from "rhea";
import { envelopeSchema, plainText } from "../lib/verbind/contracts";
import { endpointUrl, publiclyRoutable } from "../lib/verbind/egress";
import { applyMappings } from "../lib/verbind/mapping";
import { fromAmqpParts, lowercaseEnvelope, nativeAmqpParts, scrubEnvelope, validateEnvelope } from "../lib/verbind/protocol";
import { boundedBody } from "../lib/verbind/request-body";

test("preserves all six NLIP formats and requires Content", () => {
  const sample = { ...plainText("Status"), Submessages: [
    { Format: "structured", Subformat: "json", Content: { status: "ready" } },
    { Format: "binary", Subformat: "image/png", Content: "AAEC" },
    { Format: "location", Subformat: "GPS", Content: { latitude: 37.61, longitude: -122.38 } },
    { Format: "token", Subformat: "conversation_peer", Content: "correlator" },
    { Format: "generic", Subformat: "vendor", Content: null },
  ] };
  assert.deepEqual(validateEnvelope(decode(encode(sample))), sample);
  assert.equal(envelopeSchema.safeParse({ Format: "text", Subformat: "English" }).success, false);
  assert.throws(() => validateEnvelope({ Format: "binary", Subformat: "image/png", Content: "invalid!" }));
});

test("AMQP native sequence preserves message parts and converts bytes at the boundary", () => {
  const original = { Format: "binary" as const, Subformat: "image/png", Content: "AAEC",
    Submessages: [{ Format: "text" as const, Subformat: "English", Content: "Attachment" }] };
  const encoded = nativeAmqpParts(original);
  assert.deepEqual(encoded[0].Content, Buffer.from([0, 1, 2]));
  assert.deepEqual(validateEnvelope(fromAmqpParts(encoded)), original);
  const persisted = nativeAmqpParts({ ...original, Label: undefined, Submessages: original.Submessages.map((part) => ({ ...part, Label: undefined })) });
  const message = rhea.message.decode(rhea.message.encode({ body: rhea.message.sequence_section(persisted) }));
  assert.deepEqual(validateEnvelope(fromAmqpParts(message.body.content)), original);
});

test("blocks non-public destinations and credential-bearing URLs", () => {
  for (const address of ["127.0.0.1", "::1", "::ffff:127.0.0.1", "169.254.169.254", "10.1.2.3", "100.64.1.1", "fc00::1", "2001:db8::1", "64:ff9b::1"]) {
    assert.equal(publiclyRoutable(address), false, address);
  }
  for (const address of ["8.8.8.8", "2606:4700:4700::1111"]) assert.equal(publiclyRoutable(address), true, address);
  assert.throws(() => endpointUrl("https://user:pass@agent.example/nlip"));
  assert.throws(() => endpointUrl("https://agent.example/nlip?secret=key"));
  assert.throws(() => endpointUrl("http://agent.example/nlip"));
});

test("mapping selects declared fields and rejects unsafe or overlapping destinations", () => {
  const sample = { content: { tag: "V123", extra: 42 } };
  assert.deepEqual(applyMappings(sample, [{ direction: "Request", source: "$.content.tag", destination: "$.bag_tag" }]), { bag_tag: "V123" });
  assert.throws(() => applyMappings(sample, [{ direction: "Request", source: "$.content.tag", destination: "$.__proto__.secret" }]));
  assert.throws(() => applyMappings(sample, [
    { direction: "Request", source: "$.content.tag", destination: "$.value" },
    { direction: "Request", source: "$.content.extra", destination: "$.value.nested" },
  ]));
});

test("trace redaction hides tokens, binary bytes and echoed credentials", () => {
  const payload = { ...plainText("Echo private-credential"), Submessages: [
    { Format: "token" as const, Subformat: "authentication", Content: "private-token" },
    { Format: "binary" as const, Subformat: "application/pdf", Content: "secret-pdf" },
    { Format: "structured" as const, Subformat: "json", Content: { api_key: "secret-key", public: "value" } },
  ] };
  const trace = JSON.stringify(scrubEnvelope(payload, ["private-credential"]));
  for (const secret of ["private-credential", "private-token", "secret-pdf", "secret-key"]) assert.ok(!trace.includes(secret));
  assert.ok(trace.includes("value"));
});

test("interoperates with official nlip_server lowercase envelopes and null optionals", () => {
  const fromOfficialServer = {
    messagetype: null,
    format: "structured",
    subformat: "JSON",
    content: { briefId: "BRF-UA837-NRT", payoutUsd: 450 },
    label: "Executive Disruption Brief",
    submessages: [
      { format: "text", subformat: "english", content: "Recovery brief ready.", label: "Concierge Summary" },
      { format: "token", subformat: "conversation", content: "tok-abc", label: null },
    ],
  };
  const canonical = validateEnvelope(fromOfficialServer);
  assert.equal(canonical.Format, "structured");
  assert.equal(canonical.MessageType, undefined);
  assert.equal(canonical.Submessages?.length, 2);
  assert.equal(canonical.Submessages?.[1].Label, undefined);

  const wire = lowercaseEnvelope(canonical);
  assert.equal(wire.format, "structured");
  assert.equal(wire.subformat, "JSON");
  assert.equal(Array.isArray(wire.submessages), true);
});

test("enforces request body limits without a content length", async () => {
  const request = (body: Uint8Array) => new Request("https://verbind.example/api", { method: "POST", body: new Uint8Array(body) });
  assert.equal((await boundedBody(request(Uint8Array.of(65, 66)), 2, "Too large")).toString(), "AB");
  await assert.rejects(boundedBody(request(Uint8Array.of(65, 66, 67)), 2, "Too large"), { status: 413 });
});
