# Verbind

**Verbind** is a universal spatial client, runtime, and Endpoint Studio for the **Natural Language Interaction Protocol (NLIP)** — [ECMA-430](https://ecma-international.org/publications-and-standards/standards/ecma-430/), [ECMA-431 (HTTP)](https://ecma-international.org/publications-and-standards/standards/ecma-431/), [ECMA-432 (WebSocket)](https://ecma-international.org/publications-and-standards/standards/ecma-432/), and [ECMA-433 (AMQP)](https://ecma-international.org/publications-and-standards/standards/ecma-433/).

- **Live deployment**: [https://verbnd.com](https://verbnd.com)
- **Live independent `nlip_server` agent**: `https://runtime.verbnd.com/concierge/nlip/` (`GET /concierge/health`)
- **License**: [MIT](LICENSE)
- **Software Bill of Materials**: [sbom.cdx.json](sbom.cdx.json) (CycloneDX 1.5, reproducible via `pnpm sbom:generate`)

---

## Ecosystem Diversity (Models, Frameworks, and Bindings)

Verbind coordinates independent NLIP agents built across distinct server frameworks, transport bindings, and LLM runtimes in one consent-gated spatial workspace:

| Layer | Implementation | Role in Workspace |
| :--- | :--- | :--- |
| **Official Ecma TC56 `nlip_server` (`0.1.3`)** | [`agents/nlip-concierge/`](agents/nlip-concierge/) (FastAPI + Pydantic + `nlip_sdk`, optional OpenAI-compatible LLM) | Independent **OpenAI Concierge** agent synthesizing cross-vendor travel disruption recovery briefs |
| **REST Gateway (Endpoint Studio)** | Verbind Endpoint Studio JSONPath adapter (`runtime/server.ts`) | Wraps legacy JSON webhook (`/claims`) as **Allianz Travel** with signed PDF generation |
| **ECMA-431 HTTPS / JSON** | Independent Python HTTP peers (`fixtures/travel.py`) | United Airlines, FAA Airspace, Hilton Hotels, Uber Business, Stripe Treasury, SAP Concur |
| **ECMA-432 WebSocket (CBOR & JSON)** | Persistent WebSocket binding (`lib/verbind/protocol.ts`) | **BART Transit** real-time rail routing and GPS pins |
| **ECMA-433 AMQP 1.0** | `rhea` + RabbitMQ 4.1 (`--profile amqp`) | Brokered queue transport for transit/async peers |
| **Open-Weight LLM Backends** | `llama.cpp` serving `SmolLM2-1.7B` & `Qwen2.5-1.5B` (`--profile model --profile qwen`) | Hot-swappable Hosted Agents behind a single stable NLIP URL |

### Cross-Framework Interoperability Note (`nlip_server` 0.1.3)
The official upstream `nlip-server==0.1.3` Pydantic model validates lowercase keys (`format`, `subformat`, `content`, `submessages`) and serializes `null` for unset optional fields (`messagetype: null`, `label: null`), whereas ECMA-430 specifies PascalCase (`Format`, `Subformat`, `Content`, `Submessages`). Verbind's HTTP exchange layer (`lib/verbind/protocol.ts`) sends canonical ECMA-430 first, transparently negotiates lowercase wire casing when a peer responds with `HTTP 422`, and normalizes responses back to ECMA-430 while preserving `nlip_server`'s echoed `conversation` correlator tokens.

---

## Clean `compose up` Quickstart

Works identically with **Docker Compose** or **Podman Compose** on a fresh checkout. This brings up PostgreSQL 17, SeaweedFS (S3 artifacts), Mailpit (local SMTP inbox), the Python travel peers, the independent **official `nlip_server` concierge agent**, Drizzle migrations, the Verbind runtime, and the Next.js web app.

```sh
sh scripts/init-local.sh
docker compose up --build
```
*(Or `podman compose up --build` if using Podman.)*

Once healthy:
- **Verbind Web UI**: [http://localhost:3000](http://localhost:3000) → click **Launch Live Demo**
- **Local Mailpit Inbox** (magic-link sign-in emails): [http://localhost:8025](http://localhost:8025)
- **Official `nlip_server` Concierge Agent**: `http://127.0.0.1:8092/nlip/` (`GET /health`)
- **Verbind Runtime**: `http://127.0.0.1:8090/healthz`

To test the independent `nlip_server` agent directly from any terminal (locally or against production):

```sh
# Local compose stack
curl -s http://127.0.0.1:8092/health
curl -s -X POST http://127.0.0.1:8092/nlip/ \
  -H "Content-Type: application/json" \
  -d '{"format":"structured","subformat":"json","content":{"flight":"UA 837","delayMinutes":165,"amount":450}}'

# Live production instance
curl -s https://runtime.verbnd.com/concierge/health
curl -s -X POST https://runtime.verbnd.com/concierge/nlip/ \
  -H "Content-Type: application/json" \
  -d '{"format":"structured","subformat":"json","content":{"flight":"UA 837","delayMinutes":165,"amount":450}}'
```

Optional: set `OPENAI_API_KEY` (plus `OPENAI_BASE_URL` / `OPENAI_MODEL` for OpenAI, Ollama, or vLLM) before `compose up` to back the `nlip_server` concierge with a live LLM; when unset, it uses deterministic offline synthesis.

---

## Reproduce the Evaluation Table

The measured numbers in [`docs/evaluation.md`](docs/evaluation.md#local-results) come from four scripted verification commands against the clean Compose stack above:

| Evaluation Row (`docs/evaluation.md`) | Command to Reproduce | Target |
| :--- | :--- | :--- |
| Protocol unit tests (6 NLIP formats, AMQP sequence, `nlip_server` interop, SSRF, redaction, mapping, schema, CRUD) | `pnpm test` | 100% pass |
| Static analysis & production Next.js build | `pnpm lint && pnpm build` | 0 errors |
| Interoperability, consent, PDF ownership, Studio, & Mailpit smoke suite | `VERBIND_SMOKE_MAILPIT=http://127.0.0.1:8025 pnpm smoke` | 100% pass |
| Direct HTTP baseline, 20-session queue-to-dispatch p95, & 20-session end-to-end p95 | `pnpm bench` | Dispatch p95 < 1,000 ms |
| 100-node canvas drag frame time (240 sampled frames at 1440×960) | `node scripts/canvas-benchmark.mjs` | Drag p95 < 32 ms |
| Desktop & mobile end-to-end visual evidence capture | `node scripts/browser-smoke.mjs` | Evidence in `.verbind/evidence/` |
| Regenerate CycloneDX 1.5 SBOM | `pnpm sbom:generate` | Updates `sbom.cdx.json` |

### Step-by-step full reproduction

```sh
# 1. Start the clean stack in the background
sh scripts/init-local.sh
docker compose up -d --build

# 2. Run unit tests, linter, and production build check
pnpm install --frozen-lockfile
pnpm lint && pnpm test && pnpm build

# 3. Run the end-to-end interoperability & consent smoke suite
VERBIND_SMOKE_MAILPIT=http://127.0.0.1:8025 pnpm smoke

# 4. Reproduce the latency rows (direct baseline vs 20-session queued workspace)
pnpm bench

# 5. Reproduce the 100-node canvas frame timing row (requires Chromium with remote debugging on port 9335)
#    Start Chromium with: --remote-debugging-port=9335 --user-data-dir=/tmp/verbind-chrome
node scripts/canvas-benchmark.mjs

# 6. Optional: AMQP 1.0 (RabbitMQ) and dual-LLM (SmolLM2 + Qwen2.5) evaluation profiles
sh scripts/get-models.sh --qwen
docker compose --profile amqp --profile model --profile qwen up -d --build
VERBIND_SMOKE_AMQP=1 VERBIND_SMOKE_MODEL=1 VERBIND_SMOKE_QWEN=1 pnpm smoke

# 7. Clean teardown
docker compose down -v
```

---

## Host Development (Without Compose)

Configure variables from [`.env.example`](.env.example), then run:

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm storage:init
pnpm dev
```

In separate terminals, start the NLIP runtime, Python fixture peers, and the standalone `nlip_server` agent:

```sh
# Runtime (with official nlip_sdk Python worker)
uv venv .verbind/nlip-sdk
uv pip sync --require-hashes --python .verbind/nlip-sdk/bin/python runtime/requirements.txt
pnpm run runtime

# Fixture peers
pnpm demo:travel

# Official nlip_server concierge agent
uv venv agents/nlip-concierge/.venv
uv pip install --python agents/nlip-concierge/.venv/bin/python -r agents/nlip-concierge/requirements.txt
agents/nlip-concierge/.venv/bin/uvicorn app:app --app-dir agents/nlip-concierge --host 127.0.0.1 --port 8092
```

---

## Documentation & Supply Chain

- **Architecture & Threat Model**: [`docs/architecture.md`](docs/architecture.md)
- **Evaluation Protocol & Baselines**: [`docs/evaluation.md`](docs/evaluation.md)
- **Third-Party Notices**: [`docs/third-party.md`](docs/third-party.md)
- **Independent `nlip_server` Agent**: [`agents/nlip-concierge/README.md`](agents/nlip-concierge/README.md)
- **CycloneDX 1.5 SBOM**: [`sbom.cdx.json`](sbom.cdx.json)
- **License**: [`LICENSE`](LICENSE) (MIT)
