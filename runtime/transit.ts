import rhea from "rhea";
import { type Envelope } from "../lib/verbind/contracts";
import { brokerOptions, fromAmqpParts, nativeAmqpParts, validateEnvelope } from "../lib/verbind/protocol";

export function transitResponse(input: Envelope): Envelope {
  return {
    MessageType: "response",
    Format: "structured",
    Subformat: "json",
    Label: "BART Express Route",
    Content: {
      origin: "SFO International",
      destination: "Powell Street",
      travelMinutes: 31,
      line: "Yellow Line",
      fareUsd: 10.55,
      service: "BART Transit",
    },
    Submessages: [
      {
        Format: "location",
        Subformat: "GPS",
        Content: { latitude: 37.7844, longitude: -122.4079, station: "Powell St Station" },
        Label: "Transit Destination Pin",
      },
      ...(input.Submessages?.filter(({ Format }) => Format === "token") ?? []),
    ],
  };
}

export function startAmqpFixture() {
  const address = process.env.VERBIND_AMQP_BROKER;
  if (!address || process.env.VERBIND_SELF_HOSTED !== "1") return;
  const url = new URL(address);
  const container = rhea.create_container();
  const conn = container.connect(brokerOptions(url, true));
  conn.open_receiver("/queue/verbind.transit");
  container.on("message", ({ connection, message }) => {
    if (!message?.reply_to) return;
    try {
      const value = message.body?.content ?? message.body;
      const native = message.content_type === "message/x-amqp-list";
      const response = transitResponse(validateEnvelope(native ? fromAmqpParts(value) : JSON.parse(Buffer.isBuffer(value) ? value.toString("utf8") : String(value))));
      const sender = connection.open_sender(message.reply_to);
      sender.once("sendable", () => {
        sender.send({
          to: message.reply_to,
          correlation_id: message.correlation_id,
          content_type: native ? "message/x-amqp-list" : "application/json",
          body: native ? rhea.message.sequence_section(nativeAmqpParts(response)) : rhea.message.data_section(Buffer.from(JSON.stringify(response))),
        });
      });
      sender.once("accepted", () => sender.close());
    } catch { console.error("Invalid AMQP demo message"); }
  });
  function brokerError() { console.error("AMQP fixture broker is unavailable"); }
  container.on("connection_error", brokerError);
  container.on("session_error", brokerError);
  container.on("error", brokerError);
}
