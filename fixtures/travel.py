import base64
import json
import os
import ssl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def decision_pdf(flight, status):
    content = f"BT /F1 18 Tf 60 720 Td (Travel Claims - Demo) Tj 0 -35 Td (Flight {flight}: {status}) Tj ET".encode()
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
    result.extend(f"xref\n0 6\n0000000000 65535 f \n{table}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n".encode())
    return base64.b64encode(result).decode()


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
        self.send_json(200, {"name": "Airline Ops", "formats": ["text", "structured"]})

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= 1024 * 1024:
                return self.send_json(413, {"error": "Invalid request size"})
            request = json.loads(self.rfile.read(length))
            if self.path == "/airline/nlip":
                if not all(key in request for key in ("Format", "Subformat", "Content")):
                    return self.send_json(400, {"Format": "text", "Subformat": "English", "Content": "Invalid envelope"})
                tokens = [part for part in request.get("Submessages", []) if part.get("Format") == "token"]
                return self.send_json(200, {
                    "MessageType": "response", "Format": "structured", "Subformat": "json", "Label": "Flight delay receipt",
                    "Content": {"flight": "VD 2611", "origin": "SFO", "destination": "EWR", "delayMinutes": 135},
                    "Submessages": tokens,
                })
            if self.path == "/claims":
                flight = request["flight"]
                delay = request["delayMinutes"]
                if flight != "VD 2611" or not isinstance(delay, int):
                    return self.send_json(422, {"error": "Invalid synthetic receipt"})
                status = "approved" if delay >= 120 else "denied"
                return self.send_json(200, {
                    "decision": {"flight": flight, "status": status, "amount": 150 if status == "approved" else 0, "currency": "USD"},
                    "attachments": [{"Format": "binary", "Subformat": "generic/pdf", "Label": "Claim decision.pdf", "Content": decision_pdf(flight, status)}],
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
