import { lookup } from "node:dns/promises";
import type { LookupFunction } from "node:net";
import { request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
import ipaddr from "ipaddr.js";
import { AppError } from "./errors";

export const wireLimit = 8 * 1024 * 1024;
const localOrigin = (url: URL) => `${url.protocol}//${url.host}`;
const localEntries = () => new Set((process.env.VERBIND_PRIVATE_ORIGINS ?? "").split(",").map((value) => value.trim()).filter(Boolean));

export function endpointUrl(value: string, operator = false) {
  let url: URL;
  try { url = new URL(value); }
  catch { throw new AppError(400, "Enter a valid agent URL."); }
  if (url.username || url.password || url.hash || !url.hostname || url.search) {
    throw new AppError(400, "Use an endpoint URL without embedded credentials, query parameters, or a fragment.");
  }
  if (operator && localEntries().has(localOrigin(url))) return url;
  if (!(["https:", "wss:"].includes(url.protocol))) throw new AppError(400, "Use an HTTPS or secure WebSocket endpoint.");
  if (url.port && !["443", "8443"].includes(url.port)) throw new AppError(400, "Hosted endpoints use HTTPS on ports 443 or 8443.");
  return url;
}

export function publiclyRoutable(address: string) {
  try {
    const parsed = ipaddr.process(address);
    return parsed.range() === "unicast" && (parsed.kind() !== "ipv6" || /^([23])/i.test(parsed.toNormalizedString()));
  } catch { return false; }
}

export async function pinEndpoint(value: string, operator = false) {
  const url = endpointUrl(value, operator);
  const allowed = operator && localEntries().has(localOrigin(url));
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const answers = await lookup(hostname, { all: true, verbatim: true });
  if (!answers.length || (!allowed && answers.some(({ address }) => !publiclyRoutable(address)))) {
    throw new AppError(400, "The endpoint must resolve entirely to public addresses.");
  }
  const selected = answers[0];
  const pinned = ((_name, options, callback) => {
    if (typeof options === "object" && options.all) {
      (callback as unknown as (error: null, addresses: typeof answers) => void)(null, [selected]);
    } else callback(null, selected.address, selected.family);
  }) as LookupFunction;
  return { url, pinned };
}

export async function outboundJson(
  value: string, options: { method?: string; payload?: unknown; headers?: Record<string, string>; operator?: boolean; signal: AbortSignal },
) {
  const { url, pinned } = await pinEndpoint(value, options.operator);
  if (!["https:", "http:"].includes(url.protocol)) throw new AppError(400, "An HTTP endpoint is required.");
  const body = options.payload === undefined ? undefined : Buffer.from(JSON.stringify(options.payload));
  if (body && body.length > wireLimit) throw new AppError(413, "The NLIP request exceeds the wire size limit.");
  const request = url.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise<{data: unknown; headers: Record<string, string>; size: number}>((resolve, reject) => {
    const exchange = request(url, {
      method: options.method ?? "POST", lookup: pinned, agent: false, signal: options.signal,
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json", "Content-Length": body.length } : {}), ...options.headers },
    }, (response) => {
      const status = response.statusCode ?? 502;
      if (status < 200 || status >= 300) {
        response.destroy();
        reject(new AppError(422, status === 401 || status === 403 ? "The endpoint rejected authentication." : `The endpoint returned HTTP ${status}.`));
        return;
      }
      const chunks: Uint8Array[] = [];
      let size = 0;
      response.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > wireLimit) {
          response.destroy(new AppError(413, "The endpoint response exceeded the wire size limit."));
          return;
        }
        chunks.push(chunk);
      });
      response.once("error", reject);
      response.once("end", () => {
        try {
          const data: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          const headers = Object.fromEntries(Object.entries(response.headers).flatMap(([key, val]) => (
            ["content-type", "content-length", "date"].includes(key) && typeof val === "string" ? [[key, val]] : []
          )));
          resolve({ data, headers, size });
        } catch { reject(new AppError(422, "The endpoint response was not valid JSON.")); }
      });
    });
    exchange.once("error", reject);
    exchange.end(body);
  });
}
