#!/bin/sh
set -eu
if [ -e .env ]; then
  printf '%s\n' 'An .env already exists. Keep it intact and use .env.example as a reference, or choose a separate checkout.'
  exit 1
fi
umask 077
auth_secret=$(openssl rand -hex 32)
runtime_secret=$(openssl rand -hex 32)
encryption_key=$(openssl rand -base64 32)
sed -e "s/replace-this-with-a-random-local-secret/$auth_secret/" \
  -e "s/replace-this-with-a-random-runtime-secret/$runtime_secret/" \
  -e "s|replace-this-with-32-base64-encoded-bytes|$encryption_key|" .env.example > .env
printf '%s\n' 'Created a local-only .env. Start the stack with docker compose up --build (or podman compose up --build).'
