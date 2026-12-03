# NDSS evaluation protocol

## Research question

Can one client help a user complete a consented, auditable workflow across independently implemented agents while keeping the protocol exchanges inspectable?

The synthetic travel scenario starts with a structured delay receipt. The user denies a transfer, requests a fresh receipt, then approves the permitted fields. A REST Gateway forwards the data to a deterministic claims service and returns a decision PDF. A separate transit agent replies using a different binding. A published Hosted Agent can create a briefing from a result the user chooses to route.

| Criterion | Evidence |
|---|---|
| Problem definition, 10% | Travel workflow, transport and authority boundaries, and documented limitations |
| Ecosystem-grounded use case, 20% | Independent Python transport peer, CBOR and JSON WebSocket cases, RabbitMQ AMQP 1.0 profile, public NLIP invocation, and two model backends |
| Design and implementation, 30% | Desktop canvas, mobile agent list, artifact previews, exact approval, scoped grants, and trace-to-run navigation |
| Evaluation, 25% | Protocol tests, negative consent cases, manual workflow baseline, direct NLIP timing, and canvas frame timing |
| Reproducibility and clarity, 15% | Pinned service configuration and weights, migrations, test commands, and the demo runbook |

## System tests

1. Run **pnpm test** and **pnpm smoke** from a clean stack. The smoke suite checks isolation, rejection of a tampered digest, denial with no target run, idempotent approval, grant revocation, PDF ownership, and token revocation.
2. Use the AMQP and model smoke switches to run the broker and publish through both model backends. Use a local TLS certificate and a test agent under the operator allowlist to check HTTPS validation.
3. Run **pnpm bench** on documented hardware. Separate direct NLIP latency, application queue-to-start timing, end-to-end latency, and model inference. Record cold and warm results.
4. Seed 100 nodes and capture browser Performance traces while dragging a node and panning. The target is p95 drag frame time below 32 ms. The 20-session queue-to-start target is p95 below one second. Report measured results alongside these targets.

## Local results

The interoperability smoke suite passed with an independent Python agent over HTTP and HTTPS, WebSocket CBOR and JSON, and RabbitMQ AMQP 1.0 native and JSON. It also verified SMTP sign-in, exact consent and revocation, scoped PDF downloads, REST Gateway lifecycle, and a SmolLM2 to Qwen2.5 swap behind the same published endpoint. A separate clean Compose run exercised SeaweedFS storage. Chromium covered the landing page, demo, canvas, packet inspection, and mobile PDF preview.

| Local benchmark | p95 | Target |
|---|---:|---:|
| Direct HTTP to the Python fixture | 12 ms | Baseline |
| Workbench queue to dispatch, 20 simultaneous sessions | 698 ms | Under 1,000 ms |
| Workspace provisioning through the first result, 20 simultaneous sessions | 948 ms | Reported end to end |
| Canvas drag at 100 nodes, 240 sampled frames | 16.8 ms | Under 32 ms |

Measured on a single Apple M5 Pro host with 18 CPU cores and 48 GiB of RAM. The latency run warmed both paths and used the same local Python receipt agent. Workspace latency includes provisioning and result polling. The canvas run used Chromium at 1440 by 960. Cold-start and WAN latency, larger workloads, and human usability remain open evaluation questions.

## Human comparison

Recruit 6–8 participants and give them equivalent synthetic receipt and claims tasks. Counterbalance order between Verbind and a manual two-client workflow with the same agents and data-sharing rules. Record completion time, transmission errors, participants’ understanding of which fields were shared, and their ability to identify prior consent decisions. Report medians, ranges, sample size, and observed limitations.

## Demo sequence

Start the travel demo. Inspect and deny the initial proposal. Request a fresh receipt, allow it once, and open Workbench. View the claim result and inspect the related packets and consent audit. From a signed-in Studio workspace, invoke a published endpoint from a separate client, rotate its token, and switch the hosted model behind the same URL.

The participant study and final submission recording depend on human execution. The automated harness supplies reproducible system evidence.
