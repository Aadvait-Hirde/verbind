# Verbind

Verbind is a spatial client for the Natural Language Interaction Protocol. Connect agents, inspect multimodal results, approve transfers, and publish NLIP endpoints from Studio.

## Run locally

The reproducible stack uses Podman Compose, PostgreSQL, SeaweedFS, Mailpit, and the bundled travel agents. Use a fresh checkout or keep your existing environment file and configure a separate local database before migrating.

~~~sh
sh scripts/init-local.sh
podman compose up --build
~~~

Open [Verbind](http://localhost:3000) and choose **Explore the demo**. Local sign-in links arrive in the [Mailpit inbox](http://localhost:8025), which you can open from the sign-in confirmation screen. Set `AUTH_MAILPIT_URL` if you publish Mailpit on a different local port. The demo uses synthetic records and real network exchanges. The claims service generates the decision PDF on demand.

The init service applies Drizzle migrations and creates the artifact bucket. The web and runtime processes start after initialization. For a separate Compose project, pass the configuration file to Compose with --env-file and set VERBIND_ENV_FILE to its absolute path.

### Hosted Agent and AMQP profiles

Download and verify the pinned model weights.

~~~sh
sh scripts/get-models.sh --qwen
~~~

Set VERBIND_MODEL_URL=http://model:8080 and VERBIND_QWEN_URL=http://qwen:8080 in the local environment, then start the model profiles.

~~~sh
podman compose --profile model --profile qwen up --build
VERBIND_SMOKE_MODEL=1 VERBIND_SMOKE_QWEN=1 pnpm smoke
~~~

For AMQP 1.0, configure VERBIND_AMQP_BROKER=amqp://verbind:verbind-amqp-dev@rabbitmq:5672 and VERBIND_AMQP_ADDRESSES=/queue/verbind.transit. Set VERBIND_DEMO_TRANSIT_BINDING=amqp to run the onboarding demo over AMQP. Start the amqp profile and run VERBIND_SMOKE_AMQP=1 pnpm smoke.

### Existing infrastructure

Configure the variables from [.env.example](.env.example) for your environment. Use host-accessible database, SMTP, storage, and runtime URLs for host development.

~~~sh
pnpm install
pnpm db:migrate
pnpm storage:init
pnpm dev
~~~

~~~sh
uv venv .verbind/nlip-sdk
uv pip sync --require-hashes --python .verbind/nlip-sdk/bin/python runtime/requirements.txt
pnpm run runtime
~~~

The runtime uses the official Python NLIP SDK for message decoding and normalization. The container installs the same pinned requirements. For a custom Python environment set `VERBIND_NLIP_PYTHON` to its interpreter path.

The development runtime and Next.js load the same `.env*` files. In production, provide runtime variables in the process environment. Set `VERBIND_ARTIFACT_DIR` for a single host with shared local storage.

For a host-run travel demo, use the local fixture URLs `http://127.0.0.1:8091/airline/nlip` and `http://127.0.0.1:8091/claims`, with `http://127.0.0.1:8091` in `VERBIND_PRIVATE_ORIGINS` and `VERBIND_SELF_HOSTED=1`. Start the Python fixture with `pnpm demo:travel` and the queue worker with `pnpm run runtime`.

The existing Supabase instance can still supply Postgres through your SSH tunnel. Review migrations against an isolated database before applying them to a shared instance. The schema preserves the existing Better Auth tables and adds workspace tables alongside them.

## Send sign-in email through a relay

Set `AUTH_RELAY_SMTP_URL` and `AUTH_RELAY_EMAIL_FROM` to use your authorized provider and verified sender for real delivery. Use `smtps://` for implicit TLS or `smtp://` for required STARTTLS. Keep the credentials in your deployment secrets or an ignored local env file. `pnpm smtp:verify` checks the SMTP connection and credentials without sending a message.

## Publish an endpoint

In **Endpoint Studio**, create a Hosted Agent with instructions and optional text or PDF references. For a REST Gateway, configure the webhook and field mappings. Use **Preview Mapping** for provided sample data and **Run Live Test** for an actual call. Publishing requires a tested revision.

Publication shows an endpoint token once. **Deployments** shows the URL and revision history and supports pause, resume, rollback, token rotation, and revocation. An independent client can call the endpoint with the scoped token.

~~~sh
curl --request POST "$VERBIND_ENDPOINT_URL" \
  --header "Authorization: Bearer $VERBIND_ENDPOINT_TOKEN" \
  --header "Content-Type: application/json" \
  --data '{"Format":"text","Subformat":"English","Content":"Summarize the traveler options."}'
~~~

## Verification

- **pnpm lint**, **pnpm test**, and **pnpm build** check source, protocol helpers, and the production web build.
- **pnpm smoke** checks the live demo, workspace isolation, consent, packets, PDF access, and Studio publishing. Use a disposable stack because it creates synthetic users and workspaces.
- **pnpm bench** compares direct NLIP latency with the queued workspace path across 20 sessions.
- **node scripts/browser-smoke.mjs** exercises the demo and captures desktop and mobile evidence under .verbind/evidence. **node scripts/canvas-benchmark.mjs** measures drag frames with 100 stored nodes. Both use an isolated Chromium instance with a fresh profile and local debugging port 9335. Set VERBIND_BENCH_CDP if you use a different port.
- See the [architecture](docs/architecture.md), [evaluation protocol](docs/evaluation.md), and [dependency notices](docs/third-party.md).
