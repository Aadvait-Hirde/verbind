# Architecture and operational boundaries

Next.js authenticates users, projects saved workspace records, and records commands. The Node runtime owns outbound connections, inference and webhook tests, queued execution, and token-protected NLIP publication. Shared modules define envelope validation, mapping, routing, persistence, and authorization.

~~~text
Browser  <->  Next.js workspace API  <->  PostgreSQL / pg-boss
                                             ^
                                             |
                                      Node runtime  <->  NLIP peers
                                             |
                            SeaweedFS / llama.cpp / webhooks
~~~

## Workspaces and execution

Authenticated accounts can own personal and organization workspaces. Each demo guest gets a separate expiring workspace. An endpoint describes a reachable peer, while a session connection carries its binding state and encrypted conversation tokens. Canvas positions and ports are separate from messages and runs. Drag and arrange save positions as a revision-checked batch. Workspace owners can delete sessions once in-flight sends have settled. The database is authoritative for workspace data.

The workspace API accepts typed commands at /api/v1/workspace. Its GET route serves snapshots, session sequence cursors, and paginated event and packet history. Artifact requests require scoped authorization. Studio publishes immutable release revisions behind stable token-protected URLs. The public NLIP route on the runtime is /e/<slug>/nlip.

Queued sends and approval records commit together in Postgres. A send is idempotent within its session and records an attempt before calling a peer. During uncertain network failure, the run moves to **Delivery unknown**. Users can inspect failed runs before deciding whether to send a new request. Canvas wires suggest transfers. Users review selected result fields, approve the payload, and can authorize further matching sends with a session grant.

## Data and protocol boundaries

- Envelopes use ECMA-430 casing and formats. HTTPS uses JSON, WebSockets support CBOR and JSON text fallback, and the self-hosted worker supports AMQP 1.0 JSON and native sequence messages.
- A persistent Python worker uses the official NLIP SDK to validate the message model at runtime boundaries. The TypeScript runtime owns binding codecs, transport policy, and consent. Only the runtime container needs Python.
- Directory capabilities come from imported metadata, a tested publication, or a response at the configured URL. Baseline text is available when richer capabilities are unknown. Operators running multiple AMQP workers provision a unique reply queue per runtime with VERBIND_AMQP_REPLY_ADDRESS.
- Hosted egress requires public DNS resolution, pinned connections, approved TLS ports, verified certificates, and bounded exchange sizes. The self-hosted allowlist is exact to scheme, host, and port.
- Trace exports redact credentials, token contents, raw binary bytes, and sensitive headers. Packet payloads and ordinary artifact bytes expire after 30 days. Published references remain available while a revision references them. Guest workspaces expire after two hours.
- Increment VERBIND_KEY_VERSION to write with a new encryption key and retain prior keys until credentials have been rotated and old peer tokens have expired.
- Models receive instructions, supplied data, and selected reference excerpts. Agent text, metadata, and attachments are treated as untrusted inputs.

## Production topology

Host the UI at verbnd.com and the long-lived runtime at agents.verbnd.com. Use a TLS reverse proxy, expose the NLIP route and health probe, and restrict /internal to the application network. Use a separate egress network policy that denies access to private and link-local networks from hosted workers.

Set production auth, runtime, and encryption secrets. Configure a verified SMTP sender and production callback URLs. Run the migrations against a restored backup before cutover. Verify artifact access and authorization after restoration. Use the protected /internal/metrics endpoint for queue depth, oldest active run, and recent queue and execution latency. Monitor transport failures, artifact expiry, and inference latency separately.

The compatibility claim follows the tested bindings and security mechanisms. Optional peer extensions, vendor authentication, and broker-specific address provisioning require endpoint configuration.

Ecma publishes the [message specification](https://ecma-international.org/publications-and-standards/standards/ecma-430/), [HTTP binding](https://ecma-international.org/publications-and-standards/standards/ecma-431/), [WebSocket binding](https://ecma-international.org/publications-and-standards/standards/ecma-432/), [AMQP binding](https://ecma-international.org/publications-and-standards/standards/ecma-433/), and [security profiles](https://ecma-international.org/publications-and-standards/standards/ecma-434/).
