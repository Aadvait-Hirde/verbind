import base64
import json
import os
import ssl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def _pdf_escape(text):
    return text.replace("\\", "\\\\").replace("(", "[").replace(")", "]")


def make_pdf(vendor, title, subtitle, rows, footer_note):
    cmds = [
        # Subtle top header band
        "0.96 0.96 0.98 rg 0 712 612 80 re f",
        "0.88 0.88 0.91 RG 0.75 w 0 712 m 612 712 l S",
        # Vendor kicker + document title
        f"0.40 0.40 0.45 rg BT /F2 9 Tf 52 764 Td ({_pdf_escape(vendor.upper())}) Tj ET",
        f"0.09 0.09 0.11 rg BT /F2 18 Tf 52 740 Td ({_pdf_escape(title)}) Tj ET",
        f"0.40 0.40 0.45 rg BT /F1 10 Tf 52 722 Td ({_pdf_escape(subtitle)}) Tj ET",
        # Section heading
        "0.09 0.09 0.11 rg BT /F2 11 Tf 52 678 Td (VERIFIED DETERMINATION SUMMARY) Tj ET",
        "0.88 0.88 0.91 RG 0.75 w 52 668 m 560 668 l S",
    ]

    y = 642
    for label, value in rows:
        cmds.append(f"0.42 0.42 0.48 rg BT /F1 10 Tf 52 {y} Td ({_pdf_escape(label)}) Tj ET")
        cmds.append(f"0.09 0.09 0.11 rg BT /F2 10.5 Tf 230 {y} Td ({_pdf_escape(value)}) Tj ET")
        cmds.append(f"0.93 0.93 0.95 RG 0.5 w 52 {y - 10} m 560 {y - 10} l S")
        y -= 30

    # Verification callout box
    box_y = y - 54
    cmds.append(f"0.95 0.98 0.96 rg 52 {box_y} 508 46 re f")
    cmds.append(f"0.78 0.89 0.82 RG 0.75 w 52 {box_y} 508 46 re S")
    cmds.append(f"0.12 0.44 0.26 rg BT /F2 10 Tf 66 {box_y + 26} Td (PROTOCOL VERIFICATION · ECMA-430 NLIP) Tj ET")
    cmds.append(f"0.22 0.34 0.28 rg BT /F1 9.5 Tf 66 {box_y + 11} Td ({_pdf_escape(footer_note)}) Tj ET")

    # Footer
    cmds.append("0.55 0.55 0.60 rg BT /F1 8.5 Tf 52 46 Td (Generated via Verbind NLIP Agent Exchange · Auditable Consent Record Attached) Tj ET")

    content = "\n".join(cmds).encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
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
        f"xref\n0 7\n0000000000 65535 f \n{table}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n".encode()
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
    def log_message(self, format, *args):
        # Skip reverse-DNS lookup in BaseHTTPRequestHandler.address_string() which stalls on macOS.
        return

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
                    "Allianz Travel Insurance",
                    "Trip Delay Claim Determination",
                    f"Claim Reference CLM-83704 · Flight {flight} (SFO -> NRT)",
                    [
                        ("Traveler", "Maya Chen · Executive International Policy"),
                        ("Carrier & Flight", f"United Airlines {flight} (PNR K8M4Q2)"),
                        ("Verified Delay", f"{delay} minutes (Threshold: 120 minutes)"),
                        ("Adjudication Status", status.upper()),
                        ("Approved Payout", f"${amount}.00 USD"),
                        ("Disbursement Rail", "Stripe Treasury Instant Virtual Visa (Apple Pay)"),
                    ],
                    f"Signed receipt verified from United Airlines NLIP endpoint. ${amount}.00 USD authorized for immediate settlement.",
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
                    "Hilton Hotels & Resorts",
                    "Distressed Traveler Suite Hold",
                    "Confirmation HLT-994218 · Hilton San Francisco Union Square",
                    [
                        ("Guest Name", "Maya Chen (Honors Diamond)"),
                        ("Property", "Hilton SF Union Square · 333 O'Farrell St"),
                        ("Room Category", "Executive King Suite (1 Night IROPS Hold)"),
                        ("Nightly Rate", "$289.00 USD (Taxes & fees included)"),
                        ("Check-In / Checkout", "Today 3:00 PM / Tomorrow 2:00 PM Late Checkout"),
                        ("Cancellation Policy", "Fee waived under United UA 837 disruption voucher"),
                    ],
                    "Reservation held without prepayment pending traveler arrival or flight rebooking.",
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
                    "SAP Concur Travel & Expense",
                    "Corporate Disruption Audit Summary",
                    "Expense Report EXP-2026-4418 · Policy Tier: Global Executive",
                    [
                        ("Lodging (Hilton SF)", "$289.00 USD (Within $325 SFO cap)"),
                        ("Ground (Uber Business)", "$64.20 USD (Airport transfer approved)"),
                        ("Gross Disruption Spend", "$353.20 USD"),
                        ("Allianz Claim Offset", "-$450.00 USD (Settled via Stripe Treasury)"),
                        ("Net Employee Cost", "$0.00 USD"),
                        ("Compliance Result", "AUTO-APPROVED · ZERO EXCEPTIONS"),
                    ],
                    "All supporting NLIP binary PDF receipts matched and archived for corporate audit.",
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
