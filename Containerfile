FROM docker.io/library/node:24.13.0-bookworm-slim

WORKDIR /app
RUN npm install --global pnpm@11.1.2
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# Imports need a syntactically valid database URL during Next's build. The
# workspace API opens connections only at request time.
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build BETTER_AUTH_SECRET=compile-only-verbind-development-secret pnpm build

ENV NODE_ENV=production
CMD ["pnpm", "start"]
