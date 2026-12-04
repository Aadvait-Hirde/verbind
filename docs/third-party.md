# Third-party components

The local stack uses open-source software. The lockfile pins JavaScript dependencies. Compose pins service versions and the inference image digest. The model download script pins revisions and verifies SHA-256 checksums.

- Next.js and React provide the web runtime. Better Auth provides account sessions. Drizzle and PostgreSQL hold workspace data.
- [React Bits FadeContent](https://github.com/DavidHDev/react-bits/blob/1dd0bdc1b9e4244c4b549a59149986dc62ec9a03/src/ts-default/Animations/FadeContent/FadeContent.tsx) reveals landing content on scroll. Its MIT plus Commons Clause terms are included with the component. Motion and [Magic UI Animated Beam](https://magicui.design/docs/components/animated-beam) animate the route diagram and format orbit.
- React Flow provides the canvas. Dagre lays out agents and routes. The controls draw on interaction patterns from the [n8n canvas](https://github.com/n8n-io/n8n/blob/master/packages/frontend/editor-ui/src/features/workflows/canvas/components/Canvas.vue).
- The [official NLIP SDK](https://github.com/nlip-project/nlip_sdk) provides the message models in the runtime. pg-boss runs Postgres-backed jobs. rhea and RabbitMQ provide the AMQP 1.0 client and broker.
- SeaweedFS provides object storage. unpdf uses PDF.js for document processing. Mailpit and Nodemailer provide local SMTP testing.
- llama.cpp runs SmolLM2-1.7B-Instruct and Qwen2.5-1.5B-Instruct. Retain their model licenses and notices when redistributing the weights.

The supplied Pencil and brand artwork retains its original terms. The runnable fixtures use fictional providers and synthetic data. Generate an SBOM from the lockfile and container manifests for each submitted release.
