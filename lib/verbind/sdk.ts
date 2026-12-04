import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { plainText, type Envelope } from "./contracts";
import { wireLimit } from "./egress";
import { AppError } from "./errors";
import { validateEnvelope } from "./protocol";

type Reply = { id: number; envelope?: unknown; invalid?: boolean };
type Pending = (reason?: unknown, result?: unknown) => void;
let bridge: ReturnType<typeof start> | undefined;
let nextId = 0;

function unavailable() {
  return new AppError(503, "The NLIP SDK worker is unavailable. Check the runtime's Python environment.");
}

function start() {
  const local = resolve(".verbind/nlip-sdk/bin/python");
  const executable = process.env.VERBIND_NLIP_PYTHON || (existsSync(local) ? local : "python3");
  const worker = spawn(executable, ["-I", resolve("runtime/nlip-worker.py")], {
    stdio: ["pipe", "pipe", "ignore"], env: { PATH: process.env.PATH, LANG: "C.UTF-8", NODE_ENV: process.env.NODE_ENV },
  });
  const pending = new Map<number, Pending>();
  const active = { worker, pending };
  const output = createInterface({ input: worker.stdout });
  function closed() {
    if (bridge === active) bridge = undefined;
    for (const finish of pending.values()) finish(unavailable());
    output.close();
    worker.kill();
  }
  worker.once("error", closed);
  worker.once("exit", closed);
  worker.stdin.on("error", closed);
  output.on("line", (line) => {
    let response: Reply;
    try { response = JSON.parse(line) as Reply; }
    catch { closed(); return; }
    pending.get(response.id)?.(response.invalid ? new AppError(422, "The NLIP SDK rejected this envelope.") : undefined, response.envelope);
  });
  return active;
}

export async function sdkEnvelope(value: unknown, signal?: AbortSignal): Promise<Envelope> {
  const envelope = validateEnvelope(value);
  const id = ++nextId;
  const line = JSON.stringify({ id, envelope }) + "\n";
  if (Buffer.byteLength(line) > wireLimit + 96) throw new AppError(413, "The NLIP envelope exceeds the wire size limit.");
  signal?.throwIfAborted();
  const active = bridge ??= start();
  if (active.pending.size >= 32) throw new AppError(503, "The NLIP SDK worker is busy.");
  const result = await new Promise<unknown>((res, rej) => {
    const timer = setTimeout(() => finish(unavailable()), 8000).unref();
    function abort() { finish(signal?.reason); }
    function finish(reason?: unknown, data?: unknown) {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      active.pending.delete(id);
      if (reason) rej(reason);
      else res(data);
    }
    active.pending.set(id, finish);
    signal?.addEventListener("abort", abort, { once: true });
    active.worker.stdin.write(line, (error) => { if (error) finish(unavailable()); });
  });
  return validateEnvelope(result);
}

export function closeSdk() {
  bridge?.worker.kill();
}

export async function checkNlipSdk() {
  await sdkEnvelope(plainText("Verbind runtime check"), AbortSignal.timeout(5000));
}
