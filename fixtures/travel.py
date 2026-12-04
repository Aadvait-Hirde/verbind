import base64
import json
import os
import ssl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def make_pdf(title, lines):
    escaped_title = title.replace("(", "[").replace(")", "]")
    commands = [f"BT /F1 16 Tf 54 736 Td ({escaped_title}) Tj /F1 11 Tf"]
    for idx, line in enumerate(lines):
        escaped = line.replace("(", "[").replace(")", "]")
        dy = -30 if idx == 0 else -19
        commands.append(f"0 {dy} Td ({escaped}) Tj")
    commands.append("ET")
    content = " ".join(commands).encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        f"<< /Length {len(content)} >>\nstream\n".encode() + content + b"\nendstream",
    ]
    result = bytearray(b"%PDF-1.4\n")
    offsets = []
    for i, body in enumerate(objects, start=1):
        offsets.append(len(result))
        result.extend(f"{i} 0 obj\n".encode() + body + b"\nendobj\n")
    start = len(result)
    table = "".join(f"{offset:010d} 00000 n \n" for offset in offsets)
    result.extend(
        f"xref\n0 6\n0000000000 65535 f \n{table}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n".encode()
    )
    return base64.b64encode(result).decode()


DISCOVERY_DOCS = {
    "/airline/nlip": {"name": "United Airlines", "formats": ["text", "structured"]},
    "/faa/nlip": {"name": "FAA Airspace", "formats": ["text", "structured", "location"]},
    "/hilton/nlip": {"name": "Hilton Hotels", "formats": ["text", "structured", "binary"]},
    "/uber/nlip": {"name": "Uber Business", "formats": ["text", "structured", "location"]},
    "/stripe/nlip": {"name": "Stripe Treasury", "formats": ["text", "structured"]},
    "/concur/nlip": {"name": "SAP Concur", "formats": ["text", "structured", "binary"]},
    "/concierge/nlip": {"name": "OpenAI Concierge", "formats": ["text", "structured"]},
}


class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, payload):
        response = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(response)))
        self.end_headers()
        self.wfile.write(response)

    def do_GET(self):
        if self.path == "/healthz":
            return self.send_json(200, {"ready": True})
        doc = DISCOVERY_DOCS.get(self.path, {"name": "United Airlines", "formats": ["text", "structured"]})
        self.send_json(200, doc)

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= 1024 * 1024:
                return self.send_json(413, {"error": "Invalid request size"})
            request = json.loads(self.rfile.read(length))
            tokens = [part for part in request.get("Submessages", []) if isinstance(part, dict) and part.get("Format") == "token"]

            if self.path == "/airline/nlip":
                if not all(key in request for key in ("Format", "Subformat", "Content")):
                    return self.send_json(400, {"Format": "text", "Subformat": "English", "Content": "Invalid envelope"})
                return self.send_json(200, {
                    "MessageType": "response",
                    "Format": "structured",
                    "Subformat": "json",
                    "Label": "Flight Delay Receipt",
                    "Content": {
                        "flight": "UA 837",
                        "origin": "SFO",
                        "destination": "NRT",
                        "delayMinutes": 165,
                        "gate": "G9",
                        "pnr": "K8M4Q2",
                        "reason": "Hydraulic actuator inspection",
                        "rebookOption": "NH 7 (12:10 PM)",
                    },
                    "Submessages": tokens,
                })

            if self.path == "/claims":
                flight = request.get("flight", "UA 837")
                delay = request.get("delayMinutes", 165)
                if not isinstance(flight, str) or not isinstance(delay, int):
                    return self.send_json(422, {"error": "Invalid flight delay receipt"})
                status = "approved" if delay >= 120 else "denied"
                amount = 450 if (status == "approved" and delay >= 150) else (150 if status == "approved" else 0)
                pdf = make_pdf(
                    "Allianz Travel - Claim Adjudication",
                    [
                        f"Policyholder Flight: {flight} (SFO -> NRT)",
                        f"Verified Delay Duration: {delay} minutes",
                        f"Decision: {status.upper()}",
                        f"Approved Reimbursement: ${amount}.00 USD",
                        "Settlement Channel: Instant Virtual Card (Stripe Treasury)",
                    ],
                )
                return self.send_json(200, {
                    "decision": {
                        "claimId": "CLM-83704",
                        "flight": flight,
                        "status": status,
                        "amount": amount,
                        "currency": "USD",
                        "policyTier": "Executive International",
                    },
                    "attachments": [
                        {
                            "Format": "binary",
                            "Subformat": "generic/pdf",
                            "Label": "Claim Decision.pdf",
                            "Content": pdf,
                        }
                    ],
                })

            if self.path == "/faa/nlip":
                return self.send_json(200, {
                    "MessageType": "response",
                    "Format": "structured",
                    "Subformat": "json",
                    "Label": "SFO Airspace Advisory",
                    "Content": {
                        "airport": "KSFO",
                        "program": "Ground Delay GDP-28R",
                        "avgDelayMinutes": 42,
                        "ceilingFeet": 1400,
                        "status": "Active",
                    },
                    "Submessages": [
                        {
                            "Format": "location",
                            "Subformat": "GPS",
                            "Label": "SFO Terminal G Coordinates",
                            "Content": {"latitude": 37.6152, "longitude": -122.3899, "terminal": "International G"},
                        },
                        *tokens,
                    ],
                })

            if self.path == "/hilton/nlip":
                pdf = make_pdf(
                    "Hilton San Francisco Union Square",
                    [
                        "Confirmation Code: HLT-994218",
                        "Room Type: Executive King Suite (Distressed Traveler Hold)",
                        "Rate: $289.00 / night (All taxes included)",
                        "Check-In: Today 3:00 PM | Late Checkout: 2:00 PM",
                        "Cancellation: Waived under airline IROPS voucher",
                    ],
                )
                return self.send_json(200, {
                    "MessageType": "response",
                    "Format": "structured",
                    "Subformat": "json",
                    "Label": "Hotel Hold Confirmation",
                    "Content": {
                        "property": "Hilton SF Union Square",
                        "confirmation": "HLT-994218",
                        "nightlyRate": 289,
                        "nights": 1,
                        "status": "confirmed",
                    },
                    "Submessages": [
                        {
                            "Format": "binary",
                            "Subformat": "generic/pdf",
                            "Label": "Hilton Voucher.pdf",
                            "Content": pdf,
                        },
                        *tokens,
                    ],
                })

            if self.path == "/uber/nlip":
                return self.send_json(200, {
                    "MessageType": "response",
                    "Format": "structured",
                    "Subformat": "json",
                    "Label": "Airport Black Car Dispatch",
                    "Content": {
                        "service": "Uber Black",
                        "vehicle": "Mercedes-Benz EQS",
                        "etaMinutes": 6,
                        "fareUsd": 64.20,
                        "pickupZone": "Terminal G · Pillar 4",
                    },
                    "Submessages": [
                        {
                            "Format": "location",
                            "Subformat": "GPS",
                            "Label": "Curbside Pickup Pin",
                            "Content": {"latitude": 37.6164, "longitude": -122.3872, "zone": "Departures Level G4"},
                        },
                        *tokens,
                    ],
                })

            if self.path == "/stripe/nlip":
                payload = request.get("Content") if isinstance(request.get("Content"), dict) else {}
                amount = payload.get("amount", 450)
                return self.send_json(200, {
                    "MessageType": "response",
                    "Format": "structured",
                    "Subformat": "json",
                    "Label": "Instant Payout Settlement",
                    "Content": {
                        "transferId": "tr_1Verbind837",
                        "status": "settled",
                        "amount": amount,
                        "currency": "USD",
                        "cardLast4": "9842",
                        "wallet": "Apple Pay",
                    },
                    "Submessages": tokens,
                })

            if self.path == "/concur/nlip":
                pdf = make_pdf(
                    "SAP Concur - Expense Reconciliation",
                    [
                        "Expense Report: EXP-2026-4418",
                        "Hilton SF Union Square (1 night): $289.00",
                        "Uber Business Airport Transfer: $64.20",
                        "Allianz Insurance Credit Applied: -$450.00",
                        "Audit Result: COMPLIANT ($0.00 Out-Of-Pocket)",
                    ],
                )
                return self.send_json(200, {
                    "MessageType": "response",
                    "Format": "structured",
                    "Subformat": "json",
                    "Label": "Expense Audit Report",
                    "Content": {
                        "reportId": "EXP-2026-4418",
                        "policyStatus": "compliant",
                        "grossExpensesUsd": 353.20,
                        "insuranceOffsetUsd": 450.00,
                        "netOutOfPocketUsd": 0,
                    },
                    "Submessages": [
                        {
                            "Format": "binary",
                            "Subformat": "generic/pdf",
                            "Label": "Expense Audit.pdf",
                            "Content": pdf,
                        },
                        *tokens,
                    ],
                })

            if self.path == "/concierge/nlip":
                return self.send_json(200, {
                    "MessageType": "response",
                    "Format": "text",
                    "Subformat": "English",
                    "Label": "Executive Recovery Brief",
                    "Content": (
                        "UA 837 (SFO → NRT) is delayed 165 min at Gate G9 due to hydraulic actuator inspection. "
                        "Allianz Travel qualifies this delay for a $450.00 instant payout via Stripe Treasury. "
                        "A distressed-traveler room is held at Hilton SF Union Square ($289/nt, ref HLT-994218) with "
                        "BART Express (31 min) or Uber Black (6 min ETA, $64.20) ready for transfer, and SAP Concur "
                        "has pre-validated the entire recovery under zero out-of-pocket corporate policy."
                    ),
                    "Submessages": [
                        {
                            "Format": "structured",
                            "Subformat": "json",
                            "Label": "Recommended Next Steps",
                            "Content": {
                                "primaryAction": "Approve United -> Allianz transfer for $450 payout",
                                "alternateFlight": "NH 7 departing 12:10 PM",
                                "lodgingHold": "HLT-994218 (expires 9:00 PM)",
                            },
                        },
                        *tokens,
                    ],
                })

            self.send_json(404, {"error": "Not found"})
        except (ValueError, KeyError, TypeError, AttributeError):
            self.send_json(422, {"error": "Invalid request"})


if __name__ == "__main__":
    host = os.environ.get("VERBIND_FIXTURE_HOST", "127.0.0.1")
    port = int(os.environ.get("VERBIND_FIXTURE_PORT", "8091"))

    class FixtureServer(ThreadingHTTPServer):
        request_queue_size = 128

    server = FixtureServer((host, port), Handler)
    certificate = os.environ.get("VERBIND_FIXTURE_TLS_CERT")
    if certificate:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(certificate, os.environ.get("VERBIND_FIXTURE_TLS_KEY"))
        server.socket = context.wrap_socket(server.socket, server_side=True)
    server.serve_forever()
