#!/usr/bin/env node
/**
 * Generates a CycloneDX 1.5 Software Bill of Materials (sbom.cdx.json)
 * from package.json, pnpm-lock.yaml, runtime/requirements.txt,
 * agents/nlip-concierge/requirements.txt, and compose.yaml.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));

const components = new Map();

function addComponent(entry) {
  if (!components.has(entry["bom-ref"])) {
    components.set(entry["bom-ref"], entry);
  }
}

// 1. Parse pinned npm packages from pnpm-lock.yaml (packages: section)
const lockText = readFileSync(resolve(root, "pnpm-lock.yaml"), "utf8");
const packagesStart = lockText.indexOf("\npackages:\n");
if (packagesStart !== -1) {
  const sectionEnd = lockText.indexOf("\nsnapshots:\n", packagesStart);
  const block = lockText.slice(packagesStart, sectionEnd === -1 ? undefined : sectionEnd);
  const entryRe = /^  '?(@?[^@':\s]+)@([^':\s(]+)'?:\n([\s\S]*?)(?=^  '?(?:@?[^@':\s]+)@|\Z)/gm;
  let match;
  while ((match = entryRe.exec(block)) !== null) {
    const [, name, version, body] = match;
    const integrity = body.match(/integrity:\s*(sha512-[A-Za-z0-9+/=]+)/)?.[1];
    const encodedName = name.startsWith("@") ? name.replace("/", "%2F") : name;
    const purl = `pkg:npm/${encodedName}@${version}`;
    const hashes = integrity
      ? [{ alg: "SHA-512", content: Buffer.from(integrity.slice("sha512-".length), "base64").toString("hex") }]
      : undefined;
    addComponent({
      type: "library",
      "bom-ref": purl,
      name,
      version,
      purl,
      ...(hashes ? { hashes } : {}),
    });
  }
}

// 2. Parse pinned Python packages from runtime/requirements.txt and agents/nlip-concierge/requirements.txt
function parsePythonRequirements(relPath, scopeNote) {
  const text = readFileSync(resolve(root, relPath), "utf8");
  const lines = text.split(/\r?\n/);
  let current = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const pkgMatch = line.match(/^([A-Za-z0-9_.-]+)==([A-Za-z0-9_.-]+)/);
    if (pkgMatch) {
      const [, name, version] = pkgMatch;
      const normalized = name.toLowerCase().replace(/_/g, "-");
      const purl = `pkg:pypi/${normalized}@${version}`;
      current = {
        type: "library",
        "bom-ref": purl,
        name: normalized,
        version,
        purl,
        properties: [{ name: "verbind:source", value: scopeNote }],
      };
      addComponent(current);
      continue;
    }
    const hashMatch = line.match(/--hash=sha256:([a-f0-9]{64})/);
    if (hashMatch && current && !current.hashes) {
      current.hashes = [{ alg: "SHA-256", content: hashMatch[1] }];
    }
  }
}

parsePythonRequirements("runtime/requirements.txt", "runtime/requirements.txt");
parsePythonRequirements("agents/nlip-concierge/requirements.txt", "agents/nlip-concierge/requirements.txt");

// 3. Parse pinned OCI container images from compose.yaml
const composeText = readFileSync(resolve(root, "compose.yaml"), "utf8");
for (const match of composeText.matchAll(/^\s*image:\s*([^\s#]+)/gm)) {
  let image = match[1].trim();
  if (image.startsWith("${") && image.includes(":-")) {
    image = image.slice(image.indexOf(":-") + 2, -1);
  }
  if (image.startsWith("localhost/")) continue;
  const [namePart, digest] = image.split("@");
  const lastColon = namePart.lastIndexOf(":");
  const name = lastColon > namePart.lastIndexOf("/") ? namePart.slice(0, lastColon) : namePart;
  const version = digest ?? (lastColon > namePart.lastIndexOf("/") ? namePart.slice(lastColon + 1) : "latest");
  const purl = `pkg:oci/${name.split("/").pop()}@${encodeURIComponent(version)}?repository_url=${encodeURIComponent(name)}`;
  addComponent({
    type: "container",
    "bom-ref": purl,
    name,
    version,
    purl,
    properties: [{ name: "verbind:source", value: "compose.yaml" }],
  });
}

const sorted = [...components.values()].sort((a, b) => a["bom-ref"].localeCompare(b["bom-ref"]));
const fingerprint = createHash("sha256")
  .update(sorted.map((c) => c["bom-ref"]).join("\n"))
  .digest("hex");

const sbom = {
  $schema: "http://cyclonedx.org/schema/bom-1.5.schema.json",
  bomFormat: "CycloneDX",
  specVersion: "1.5",
  serialNumber: `urn:uuid:${fingerprint.slice(0, 8)}-${fingerprint.slice(8, 12)}-5${fingerprint.slice(13, 16)}-8${fingerprint.slice(17, 20)}-${fingerprint.slice(20, 32)}`,
  version: 1,
  metadata: {
    component: {
      type: "application",
      "bom-ref": `pkg:npm/${pkg.name}@${pkg.version}`,
      name: pkg.name,
      version: pkg.version,
      licenses: [{ license: { id: "MIT" } }],
      description: "Universal spatial client, runtime, and studio for ECMA-430 NLIP agents.",
    },
    tools: {
      components: [
        {
          type: "application",
          name: "verbind-sbom-generator",
          version: pkg.version,
        },
      ],
    },
  },
  components: sorted,
};

const outPath = resolve(root, "sbom.cdx.json");
writeFileSync(outPath, `${JSON.stringify(sbom, null, 2)}\n`);
console.log(`Generated ${outPath} with ${sorted.length} components.`);
