import { decode, encode } from "cborg";
import rhea from "rhea";
import WebSocket from "ws";
import type { agentEndpoints } from "../../db/workspace";
import { envelopeSchema, type Envelope, type Message } from "./contracts";
import { outboundJson, pinEndpoint, wireLimit } from "./egress";
import { AppError } from "./errors";

type Endpoint = typeof agentEndpoints.$inferSelect;
export type Exchange = { data: unknown; headers?: Record<string, string>; size: number };

export function mapParts(envelope: Envelope, transform: (part: Message) => Message): Envelope {
  const { Submessages, MessageType, ...primary } = envelope;
  return { ...transform(primary), ...(MessageType ? { MessageType } : {}), ...(Submessages ? { Submessages: Submessages.map(transform) } : {}) };
}

export function validateEnvelope(input: unknown): Envelope {
  const value = envelopeSchema.safeParse(readEnvelopeFields(input));
  if (!value.success) throw new AppError(422, "The response did not match the NLIP envelope schema.");
  return mapParts(value.data, (part) => {
    if (part.Format !== "binary") return part;
    if (part.Content instanceof Uint8Array) return { ...part, Content: Buffer.from(part.Content).toString("base64") };
    if (typeof part.Content !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(part.Content) || part.Content.length % 4 !== 0) {
      throw new AppError(422, "Binary NLIP content must be bytes or base64.");
    }
    return part;
  });
}

const envelopeFields = new Map(Object.entries({
  format: "Format", subformat: "Subformat", content: "Content", label: "Label", messagetype: "MessageType", submessages: "Submessages",
}));

function readEnvelopeFields(input: unknown, primary = true): unknown {
  if (!input || typeof input !== "object" || Array.isArray(input)) return input;
  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    const field = envelopeFields.get(key.toLowerCase());
    if (!field || (!primary && (field === "Submessages" || field === "MessageType"))) continue;
    if (Object.hasOwn(fields, field)) throw new AppError(422, "The NLIP envelope has duplicate field names.");
    if (value === null && (field === "Label" || field === "MessageType" || field === "Submessages")) continue;
    fields[field] = field === "Submessages" && Array.isArray(value) ? value.map((part) => readEnvelopeFields(part, false)) : value;
  }
  return fields;
}

export function lowercaseEnvelope(envelope: Envelope): Record<string, unknown> {
  const part = (item: Message) => ({
    format: item.Format,
    subformat: item.Subformat,
    content: item.Content,
    ...(item.Label !== undefined ? { label: item.Label } : {}),
  });
  return {
    ...(envelope.MessageType ? { messagetype: envelope.MessageType } : {}),
    ...part(envelope),
    ...(envelope.Submessages?.length ? { submessages: envelope.Submessages.map(part) } : {}),
  };
}

export function scrubEnvelope(input: Envelope, secrets: string[] = []) {
  return mapParts(input, (part) => ({
    ...part,
    Label: part.Label ? String(scrubValue(part.Label, secrets)) : undefined,
    Content: part.Format === "token" ? "[redacted]" : part.Format === "binary" ? "[binary artifact]" : scrubValue(part.Content, secrets),
  }));
}

export function scrubValue(value: unknown, secrets: string[]): unknown {
  if (typeof value === "string") return secrets.filter(Boolean).reduce((text, secret) => text.replaceAll(secret, "[redacted]"), value);
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, secrets));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, val]) => [
      key, /token|secret|authorization|password|api[-_]?key/i.test(key) ? "[redacted]" : scrubValue(val, secrets),
    ]));
  }
  return value;
}

function binaryParts(envelope: Envelope) {
  return mapParts(envelope, (part) => {
    const { Label, ...message } = part;
    const normalized = Label === undefined ? message : { ...message, Label };
    return part.Format === "binary"
      ? { ...normalized, Subformat: part.Subformat.replace(/;base64$/, ""), Content: Buffer.from(String(part.Content), "base64") } : normalized;
  });
}

export async function exchange(endpoint: Endpoint, envelope: Envelope, headers: Record<string, string>, signal: AbortSignal, connectionKey = endpoint.id): Promise<Exchange> {
  const operator = endpoint.source === "Demo" || process.env.VERBIND_SELF_HOSTED === "1";
  if (endpoint.transport === "AMQP") return exchangeAmqp(endpoint, envelope, signal);
  if (endpoint.transport === "WebSocket") return exchangeWebSocket(endpoint, envelope, headers, signal, operator, connectionKey);
  try {
    return await outboundJson(endpoint.url, { payload: envelope, headers, signal, operator });
  } catch (error) {
    // Official Ecma TC56 nlip_server==0.1.3 validates lowercase Pydantic fields and returns HTTP 422 on PascalCase.
    if (error instanceof AppError && error.message === "The endpoint returned HTTP 422.") {
      return outboundJson(endpoint.url, { payload: lowercaseEnvelope(envelope), headers, signal, operator });
    }
    throw error;
  }
}

const sockets = new Map<string, { socket: WebSocket; timer: NodeJS.Timeout; headers: string }>();
export function closeSocket(key: string) {
  const previous = sockets.get(key);
  if (!previous) return;
  sockets.delete(key);
  clearTimeout(previous.timer);
  previous.socket.terminate();
}

async function exchangeWebSocket(endpoint: Endpoint, envelope: Envelope, headers: Record<string, string>, signal: AbortSignal, operator: boolean, key: string) {
  const { url, pinned } = await pinEndpoint(endpoint.url, operator);
  const text = endpoint.binding.textFrames ?? url.pathname.replace(/\/$/, "").endsWith("/text");
  const payload = text ? JSON.stringify(envelope) : encode(binaryParts(envelope));
  if (Buffer.byteLength(payload) > wireLimit) throw new AppError(413, "The NLIP request exceeds the wire size limit.");
  const headerKey = JSON.stringify(headers);
  let previous = sockets.get(key);
  if (previous && (previous.socket.readyState !== WebSocket.OPEN || previous.headers !== headerKey)) {
    closeSocket(key);
    previous = undefined;
  }
  if (!previous && sockets.size >= 200) closeSocket(sockets.keys().next().value!);
  const socket = previous?.socket ?? new WebSocket(url, {
    lookup: pinned, maxPayload: wireLimit, followRedirects: false, perMessageDeflate: false, headers,
  });
  if (previous) clearTimeout(previous.timer);
  if (!previous) socket.on("error", ignoreSocketError);
  return new Promise<Exchange>((resolve, reject) => {
    function cleanup() {
      signal.removeEventListener("abort", abort);
      socket.off("open", send);
      socket.off("close", closed);
      socket.off("message", received);
      socket.off("error", failed);
    }
    function finish(error?: unknown, response?: Exchange) {
      cleanup();
      if (error || !response) {
        if (sockets.has(key)) closeSocket(key);
        else socket.terminate();
        reject(error ?? new Error("The WebSocket closed before answering."));
      } else {
        sockets.set(key, { socket, headers: headerKey, timer: setTimeout(() => closeSocket(key), 60_000).unref() });
        resolve(response);
      }
    }
    function abort() { finish(signal.reason); }
    function closed() { finish(new Error("The WebSocket closed before answering.")); }
    function failed(error: Error) { finish(error); }
    function send() { socket.send(payload, { binary: !text }, (error) => { if (error) failed(error); }); }
    function received(data: Buffer, binary: boolean) {
      try { finish(undefined, { data: binary ? decode(data) : JSON.parse(data.toString("utf8")), size: data.length }); }
      catch { finish(new AppError(422, "The WebSocket response could not be decoded.")); }
    }
    signal.addEventListener("abort", abort, { once: true });
    socket.once("close", closed);
    socket.once("error", failed);
    socket.once("message", received);
    if (signal.aborted) abort();
    else if (socket.readyState === WebSocket.OPEN) send();
    else socket.once("open", send);
  });
}

function ignoreSocketError() {}

// Broker credentials are operator configuration and never enter an agent manifest.
type PendingReply = { resolve: (value: Exchange) => void; reject: (error: unknown) => void };
type Broker = { connection: rhea.Connection; replyTo: string; pending: Map<string, PendingReply> };
let activeBroker: Broker | undefined;

function openBroker(url: URL) {
  const instance = rhea.create_container();
  const replyTo = process.env.VERBIND_AMQP_REPLY_ADDRESS ?? "/queue/verbind.replies";
  const connection = instance.connect(brokerOptions(url, false));
  const pending = new Map<string, PendingReply>();
  const broker = { connection, replyTo, pending };
  connection.open_receiver({ source: { address: replyTo }, credit_window: 32 });
  const disconnected = () => {
    if (activeBroker === broker) activeBroker = undefined;
    for (const waiter of pending.values()) waiter.reject(new Error("The broker closed the AMQP connection."));
    connection.close();
  };
  instance.on("connection_error", disconnected);
  instance.on("session_error", disconnected);
  instance.on("receiver_error", disconnected);
  instance.on("disconnected", disconnected);
  instance.on("error", disconnected);
  instance.on("message", ({ message }) => {
    const waiter = message && pending.get(String(message.correlation_id ?? ""));
    if (!message || !waiter) return;
    try {
      const value = message.body?.content ?? message.body;
      const data = message.content_type === "message/x-amqp-list" ? fromAmqpParts(value) : JSON.parse(Buffer.isBuffer(value) ? value.toString("utf8") : String(value));
      waiter.resolve({ data, size: Buffer.byteLength(JSON.stringify(data)) });
    } catch { waiter.reject(new AppError(422, "The AMQP response could not be decoded.")); }
  });
  return broker;
}

function exchangeAmqp(endpoint: Endpoint, envelope: Envelope, signal: AbortSignal): Promise<Exchange> {
  const address = endpoint.binding.address;
  const url = process.env.VERBIND_AMQP_BROKER;
  if (process.env.VERBIND_SELF_HOSTED !== "1" || !url || !address) {
    throw new AppError(422, "AMQP requires a broker and a target address configured by the self-host operator.");
  }
  activeBroker ??= openBroker(new URL(url));
  const { connection, pending, replyTo } = activeBroker;
  const correlation = crypto.randomUUID();
  const native = !endpoint.binding.textFrames;
  const body = native ? rhea.message.sequence_section(nativeAmqpParts(envelope)) : rhea.message.data_section(Buffer.from(JSON.stringify(envelope)));
  return new Promise((resolve, reject) => {
    const sender = connection.open_sender(address);
    function clear() {
      signal.removeEventListener("abort", abort);
      pending.delete(correlation);
      sender.close();
    }
    function failed(error: unknown) { clear(); reject(error); }
    function abort() { failed(signal.reason); }
    pending.set(correlation, { resolve(value) { clear(); resolve(value); }, reject: failed });
    sender.once("sender_error", () => failed(new Error("The broker rejected the target address.")));
    sender.once("rejected", () => failed(new AppError(422, "The broker rejected the message.")));
    sender.once("sendable", () => {
      if (!pending.has(correlation)) return;
      try {
        sender.send({ to: address, reply_to: replyTo, correlation_id: correlation,
          content_type: native ? "message/x-amqp-list" : "application/json", body });
      } catch (error) { failed(error); }
    });
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
  });
}

export function brokerOptions(url: URL, reconnect: boolean): rhea.ConnectionOptions {
  const secure = url.protocol === "amqps:";
  const common = { host: url.hostname, port: Number(url.port || (secure ? 5671 : 5672)), reconnect,
    username: decodeURIComponent(url.username), password: decodeURIComponent(url.password) };
  return secure ? { ...common, transport: "tls", rejectUnauthorized: true } : { ...common, transport: "tcp" };
}

export function nativeAmqpParts(envelope: Envelope) {
  const converted = binaryParts(envelope);
  const { Submessages, ...primary } = converted;
  return [primary, ...(Submessages ?? [])];
}

export function fromAmqpParts(value: unknown) {
  if (!Array.isArray(value) || !value.length || !value[0] || typeof value[0] !== "object") throw new Error("Invalid AMQP message sequence.");
  return { ...value[0], ...(value.length > 1 ? { Submessages: value.slice(1) } : {}) };
}
