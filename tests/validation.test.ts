import assert from "node:assert/strict";
import { test } from "node:test";
import { commandSchema } from "../lib/verbind/contracts";
import { applyMappings } from "../lib/verbind/mapping";
import { compileOutputSchema } from "../lib/verbind/output-schema";

test("output schemas that share an $id compile independently", () => {
  const $id = "https://verbind.example/result";
  const loose = compileOutputSchema({ $id, type: "object" });
  const strict = compileOutputSchema({ $id, type: "object", properties: { status: { type: "string" } }, required: ["status"] });
  assert.equal(loose({}), true);
  assert.equal(strict({}), false);
  assert.equal(strict({ status: "approved" }), true);
  assert.equal(compileOutputSchema({ $id, type: "object" })({}), true);
});

test("output schemas reject regular-expression keywords and oversized input", () => {
  for (const schema of [
    { type: "string", pattern: "^(a+)+$" },
    { type: "object", patternProperties: { "^x": { type: "string" } } },
    { type: "object", propertyNames: { pattern: "^a" } },
    { type: "object", description: "x".repeat(40_000) },
  ]) assert.throws(() => compileOutputSchema(schema), { status: 422 });
  const named = compileOutputSchema({ type: "object", properties: { pattern: { type: "string" } } });
  assert.equal(named({ pattern: "a property may still be called pattern" }), true);
});

test("mapping destinations may use names that plain objects inherit", () => {
  const mapped = applyMappings({ content: { value: 1 } }, [{ direction: "Request", source: "$.content.value", destination: "$.toString.inner" }]);
  assert.deepEqual(mapped, { toString: { inner: 1 } });
});

test("workspace CRUD and canvas positioning commands validate cleanly", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const second = "22222222-2222-4222-8222-222222222222";
  for (const valid of [
    { type: "session.rename", sessionId: id, name: "Flight Recovery" },
    { type: "agent.update", endpointId: id, name: "Ops Agent", description: "Handles rebooking", formats: ["text", "structured"] },
    { type: "agent.delete", endpointId: id },
    { type: "agent.discover", endpointId: id },
    { type: "studio.delete", id },
    { type: "workspace.delete", workspaceId: id },
    { type: "workspace.policies", policies: { transfer: "ask", location: "deny", binary: "allow", identity: "ask" } },
    { type: "agent.connect", sessionId: id, endpointId: second, x: 240, y: 120 },
  ]) {
    assert.equal(commandSchema.safeParse(valid).success, true, `Expected ${valid.type} to pass`);
  }

  for (const invalid of [
    { type: "session.rename", sessionId: id, name: "   " },
    { type: "agent.update", endpointId: id, name: "Ops", formats: [] },
    { type: "agent.delete", endpointId: "not-a-uuid" },
    { type: "workspace.delete", workspaceId: "bad" },
    { type: "workspace.policies", policies: { transfer: "invalid", location: "ask", binary: "ask", identity: "ask" } },
    { type: "agent.connect", sessionId: id, endpointId: second, x: 500_000, y: 0 },
  ]) {
    assert.equal(commandSchema.safeParse(invalid).success, false, `Expected invalid ${invalid.type} to fail`);
  }
});
