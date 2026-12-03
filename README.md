# Verbind

## Local development

Open an SSH tunnel to the Supabase host and leave it running while developing.

```sh
ssh -N -i ~/.ssh/jetstream2 -o ExitOnForwardFailure=yes \
  -L 127.0.0.1:15432:127.0.0.1:5433 \
  -L 127.0.0.1:8000:127.0.0.1:8000 \
  exouser@149.165.152.164
```

Set these values in `.env`. Generate a Better Auth secret with `openssl rand -base64 32`.

```dotenv
DATABASE_URL=postgresql://verbind:YOUR_DATABASE_PASSWORD@127.0.0.1:15432/verbind
BETTER_AUTH_SECRET=YOUR_BETTER_AUTH_SECRET
BETTER_AUTH_URL=http://localhost:3000
```

```sh
pnpm install
pnpm db:migrate
pnpm dev
```

After editing `db/schema.ts`, run `pnpm db:generate` to create a migration and
`pnpm db:migrate` to apply it. Better Auth serves email and password authentication
under `/api/auth`.

## Supabase on the instance

The Docker Compose project lives at `~/verbind-supabase` on the instance.
Use `docker compose ps` there to check service health. The tunnel also makes
Supabase Studio available at `http://localhost:8000`. Studio credentials live
in the server's `~/verbind-supabase/.env`, and the Verbind database password
lives in `~/verbind-supabase/verbind-db-password`.
