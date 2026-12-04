FROM docker.io/library/node:24.13.0-bookworm-slim

WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv && rm -rf /var/lib/apt/lists/*
COPY runtime/requirements.txt /tmp/verbind-nlip-requirements.txt
RUN python3 -m venv /opt/verbind-nlip && /opt/verbind-nlip/bin/pip install --no-cache-dir --require-hashes -r /tmp/verbind-nlip-requirements.txt
ENV VERBIND_NLIP_PYTHON=/opt/verbind-nlip/bin/python
RUN npm install --global pnpm@11.1.2
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# Imports need a syntactically valid database URL during Next's build. The
# workspace API opens connections only at request time.
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build BETTER_AUTH_SECRET=compile-only-verbind-development-secret pnpm build

ENV NODE_ENV=production
CMD ["pnpm", "start"]
