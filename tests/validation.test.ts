import assert from "node:assert/strict";
import { test } from "node:test";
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
