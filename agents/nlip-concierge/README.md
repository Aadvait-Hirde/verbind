# Independent `nlip_server` Concierge Agent

A standalone ECMA-430 NLIP agent built directly on the official Ecma TC56 [`nlip-server`](https://github.com/nlip-project/nlip_server) (`0.1.3`) and [`nlip-sdk`](https://github.com/nlip-project/nlip_sdk) (`0.1.3`) packages (FastAPI + Pydantic).

It demonstrates true cross-framework interoperability with Verbind:

- **Framework**: Official `nlip_server.server.SafeApplication` + `NLIP_Session` + `setup_server` (zero custom HTTP boilerplate).
- **Wire interoperability**: `nlip_server==0.1.3` validates lowercase JSON fields (`format`, `subformat`, `content`, `submessages`) via Pydantic, while ECMA-430 specifies PascalCase (`Format`, `Subformat`, `Content`, `Submessages`). Verbind detects `HTTP 422` and transparently negotiates `nlip_sdk` lowercase wire casing while normalizing responses back to canonical ECMA-430.
- **Conversation correlation**: `nlip_server`'s `correlated_execute` automatically echoes Verbind's encrypted `conversation_verbind` token submessage.
- **Optional LLM harness**: Set `OPENAI_API_KEY` (and optionally `OPENAI_BASE_URL` / `OPENAI_MODEL` for OpenAI, Ollama, or vLLM) to generate natural-language briefs with an LLM, or leave unset for deterministic offline synthesis.

## Run standalone

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app:app --host 0.0.0.0 --port 8092
```

## Verify directly

```sh
curl -s http://127.0.0.1:8092/health
curl -s -X POST http://127.0.0.1:8092/nlip/ \
  -H "Content-Type: application/json" \
  -d '{"format":"text","subformat":"english","content":"Summarize recovery options for UA 837"}'
```
