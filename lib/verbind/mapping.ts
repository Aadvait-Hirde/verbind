import { type Mapping } from "./contracts";
import { AppError } from "./errors";

export function fieldPath(path: string) {
  if (!/^\$(?:\.[\w-]+)+$/.test(path)) throw new AppError(400, "Use a field path such as $.content.tag.");
  const parts = path.slice(2).split(".");
  if (parts.some((part) => ["__proto__", "constructor", "prototype"].includes(part))) throw new AppError(400, "The mapping path contains a reserved field.");
  return parts;
}

export function applyMappings(input: unknown, mappings: Mapping[]) {
  const output: Record<string, unknown> = {};
  for (const mapping of mappings) {
    let value = input;
    for (const key of fieldPath(mapping.source)) {
      if (!value || typeof value !== "object" || !Object.hasOwn(value, key)) throw new AppError(422, `Source field ${mapping.source} is missing.`);
      value = (value as Record<string, unknown>)[key];
    }
    const destination = fieldPath(mapping.destination);
    const leaf = destination.pop()!;
    let parent = output;
    for (const key of destination) {
      // An own-property check keeps inherited names such as toString from reading as occupied.
      const node = Object.hasOwn(parent, key) ? parent[key] : (parent[key] = {});
      if (!node || typeof node !== "object" || Array.isArray(node)) throw new AppError(422, "Mapping destinations overlap.");
      parent = node as Record<string, unknown>;
    }
    if (Object.hasOwn(parent, leaf)) throw new AppError(422, "Mapping destinations overlap.");
    parent[leaf] = structuredClone(value);
  }
  return output;
}

