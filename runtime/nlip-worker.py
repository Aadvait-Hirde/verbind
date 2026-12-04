import json
import sys

from nlip_sdk.nlip import NLIP_Message, NLIP_SubMessage
from pydantic import JsonValue, ValidationError


class WirePart(NLIP_SubMessage):
    # ECMA-430 permits JSON arrays, scalars, and null in addition to objects.
    content: JsonValue


class WireEnvelope(NLIP_Message):
    content: JsonValue
    submessages: list[WirePart] | None = None


KEYS = dict(format="Format", subformat="Subformat", content="Content", label="Label",
            messagetype="MessageType", submessages="Submessages")


def from_wire(fields):
    return {
        key.lower(): [from_wire(part) for part in value] if key.lower() == "submessages" else value
        for key, value in fields.items()
    }


def to_wire(fields):
    return {
        KEYS[key]: [to_wire(part) for part in value] if key == "submessages" else value
        for key, value in fields.items()
        if key == "content" or value is not None
    }


for line in sys.stdin.buffer:
    request = json.loads(line)
    try:
        validated = WireEnvelope.model_validate(from_wire(request["envelope"]))
        reply = {"id": request["id"], "envelope": to_wire(validated.model_dump(mode="json"))}
    except (ValidationError, ValueError, TypeError, RecursionError):
        reply = {"id": request["id"], "invalid": True}
    print(json.dumps(reply, ensure_ascii=True, separators=(",", ":")), flush=True)
