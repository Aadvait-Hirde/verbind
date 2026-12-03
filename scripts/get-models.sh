#!/bin/sh
set -eu

destination=${VERBIND_MODEL_DIR:-./models}
mkdir -p "$destination"

download() {
  file=$1
  url=$2
  expected=$3
  if [ ! -f "$destination/$file" ]; then
    curl --fail --location --retry 2 "$url" --output "$destination/$file.part"
    printf '%s  %s\n' "$expected" "$destination/$file.part" | shasum -a 256 -c
    mv "$destination/$file.part" "$destination/$file"
  fi
  printf '%s  %s\n' "$expected" "$destination/$file" | shasum -a 256 -c
}

download smollm2-1.7b-instruct-q4_k_m.gguf \
  https://huggingface.co/HuggingFaceTB/SmolLM2-1.7B-Instruct-GGUF/resolve/6a7e793/smollm2-1.7b-instruct-q4_k_m.gguf \
  decd2598bc2c8ed08c19adc3c8fdd461ee19ed5708679d1c54ef54a5a30d4f33

if [ "${1:-}" = "--qwen" ]; then
  download qwen2.5-1.5b-instruct-q4_k_m.gguf \
    https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf \
    6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e
fi
