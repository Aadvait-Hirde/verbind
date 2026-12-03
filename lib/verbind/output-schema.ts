import Ajv, { type ValidateFunction } from "ajv";
import { AppError } from "./errors";

const maxSchemaLength = 32_000;
const maxCachedSchemas = 64;
const compiled = new Map<string, ValidateFunction>();

// Output schemas come from workspace users and compile into code that runs in the shared runtime.
// Each schema gets its own compiler so a $id cannot collide across compiles, compiled validators
// are cached with a fixed bound, and regular-expression keywords are rejected because a crafted
// pattern can stall the event loop through catastrophic backtracking.
export function compileOutputSchema(schema: Record<string, unknown>) {
  const key = JSON.stringify(schema);
  if (key.length > maxSchemaLength) throw new AppError(422, "Keep the result schema under 32 KB.");
  const cached = compiled.get(key);
  if (cached) {
    compiled.delete(key);
    compiled.set(key, cached);
    return cached;
  }
  let validate: ValidateFunction;
  try {
    const compiler = new Ajv({ strict: true, validateFormats: false, allErrors: true });
    compiler.removeKeyword("pattern");
    compiler.removeKeyword("patternProperties");
    validate = compiler.compile(structuredClone(schema));
  } catch {
    throw new AppError(422, "Enter a supported JSON Schema for the result. The pattern and patternProperties keywords are not supported.");
  }
  compiled.set(key, validate);
  if (compiled.size > maxCachedSchemas) compiled.delete(compiled.keys().next().value!);
  return validate;
}
