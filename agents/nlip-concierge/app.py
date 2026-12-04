"""
Independent NLIP Concierge Agent built on the official Ecma TC56 `nlip_server`
and `nlip_sdk` reference packages (FastAPI + Pydantic).

Exposes:
  - POST /nlip/         (official nlip_server route)
  - GET  /health        (official nlip_server health check)
  - GET  /health/ready  (official nlip_server readiness probe)

Supports an optional OpenAI-compatible LLM backend via OPENAI_API_KEY /
OPENAI_BASE_URL / OPENAI_MODEL, and falls back to a deterministic synthesis
engine so `compose up` works offline with zero external API keys.
"""

from __future__ import annotations

import json
import os
import urllib.request
from typing import Any

from nlip_sdk.nlip import AllowedFormats, NLIP_Factory, NLIP_Message, NLIP_SubMessage
from nlip_server.server import NLIP_Session, SafeApplication, setup_server


def _extract_payloads(msg: NLIP_Message) -> tuple[list[str], list[dict[str, Any]], list[str]]:
    texts: list[str] = []
    structured: list[dict[str, Any]] = []
    locations: list[str] = []

    def inspect_part(fmt: Any, content: Any) -> None:
        key = str(fmt.value if hasattr(fmt, "value") else fmt).lower()
        if key == "text" and isinstance(content, str):
            texts.append(content.strip())
        elif key == "structured" and isinstance(content, dict):
            structured.append(content)
        elif key == "location":
            locations.append(json.dumps(content) if isinstance(content, dict) else str(content))

    inspect_part(msg.format, msg.content)
    for sub in msg.submessages or []:
        inspect_part(sub.format, sub.content)

    return texts, structured, locations


def _call_optional_llm(prompt: str, context: dict[str, Any]) -> str | None:
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        return None
    base_url = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini").strip() or "gpt-4o-mini"

    body = json.dumps({
        "model": model,
        "temperature": 0.2,
        "max_tokens": 220,
        "messages": [
            {
                "role": "system",
                "content": (
                    "You are an executive travel disruption concierge communicating over ECMA-430 NLIP. "
                    "Produce a concise two-sentence action summary from the verified structured facts."
                ),
            },
            {
                "role": "user",
                "content": f"Request: {prompt}\nVerified facts: {json.dumps(context)}",
            },
        ],
    }).encode("utf-8")

    req = urllib.request.Request(
        f"{base_url}/chat/completions",
        data=body,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            parsed = json.loads(resp.read().decode("utf-8"))
            choices = parsed.get("choices") or []
            if choices and isinstance(choices[0], dict):
                text = (choices[0].get("message") or {}).get("content")
                if isinstance(text, str) and text.strip():
                    return text.strip()
    except Exception:
        return None
    return None


class ConciergeSession(NLIP_Session):
    async def execute(self, msg: NLIP_Message) -> NLIP_Message:
        texts, structured, locations = _extract_payloads(msg)
        prompt = " ".join(texts) or "Synthesize cross-vendor travel disruption recovery plan."

        merged: dict[str, Any] = {}
        for item in structured:
            merged.update(item)

        flight = str(merged.get("flight") or "UA 837")
        delay_minutes = merged.get("delayMinutes", 165)
        rebook = str(merged.get("rebookOption") or "NH 7 (12:10 PM)")
        payout = merged.get("amount", 450)
        hotel = str(merged.get("property") or "Hilton SF Union Square")
        audit_status = str(merged.get("auditStatus") or "Policy Compliant")

        llm_summary = _call_optional_llm(prompt, merged)
        backend_label = (
            f"nlip_server + {os.environ.get('OPENAI_MODEL', 'gpt-4o-mini')}"
            if llm_summary
            else "nlip_server 0.1.3 (FastAPI / nlip_sdk)"
        )
        summary_text = llm_summary or (
            f"Recovery plan synthesized for {flight} (+{delay_minutes} min delay): "
            f"${payout} claim settled, {hotel} suite held, rebooking option {rebook} queued, "
            f"and Concur reconciliation marked {audit_status}."
        )

        brief: dict[str, Any] = {
            "briefId": "BRF-UA837-NRT",
            "traveler": "Maya Chen",
            "flight": flight,
            "recommendedRebook": rebook,
            "hotel": hotel,
            "payoutUsd": payout,
            "netOutOfPocketUsd": 0,
            "auditStatus": audit_status,
            "inputsMerged": len(structured) + len(locations),
            "framework": backend_label,
            "protocol": "ECMA-430 / official nlip_server",
        }

        response = NLIP_Factory.create_json(brief, label="Executive Disruption Brief")
        response.add_submessage(
            NLIP_SubMessage(
                format=AllowedFormats.text,
                subformat="english",
                label="Concierge Summary",
                content=summary_text,
            )
        )
        return response


class ConciergeApplication(SafeApplication):
    def create_session(self) -> NLIP_Session:
        session = ConciergeSession()
        session.set_correlator()
        return session


app = setup_server(ConciergeApplication())
