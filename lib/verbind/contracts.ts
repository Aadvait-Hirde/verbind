import { z } from "zod";

export const formats = ["text", "structured", "binary", "location", "token", "generic"] as const;
export const formatSchema = z.enum(formats);
export type Format = (typeof formats)[number];
export const transports = ["HTTPS", "WebSocket", "AMQP"] as const;
export type Transport = (typeof transports)[number];

const messageSchema = z.object({
  Format: formatSchema,
  Subformat: z.string().min(1).max(512),
  Content: z.custom<unknown>((value) => value !== undefined, "Content is required"),
  Label: z.string().max(512).optional(),
});
export const envelopeSchema = messageSchema.extend({
  MessageType: z.string().max(512).optional(),
  Submessages: z.array(messageSchema).max(32).optional(),
});
export type Message = z.infer<typeof messageSchema>;
export type Envelope = z.infer<typeof envelopeSchema>;

export type Agent = {
  id: string; name: string; description: string; url: string; transport: Transport;
  source: "Demo" | "Studio" | "External"; formats: Format[]; brand?: string; status?: string;
  capabilitySource?: string; capabilityVerified?: boolean; capabilityExpiry?: string; catalogKey?: string;
};

export type Activity = { id: string; title: string; detail: string; status: string; time: string; runId?: string };
export type Packet = {
  id: string; direction: "REQ" | "RES"; route: string; transport: Transport; time: string;
  elapsed?: number; size?: number; truncated?: boolean; envelope: unknown; valid: boolean;
  headers?: Record<string, string>; runId?: string;
};

export type ArtifactView = { id: string; name: string; mime: string; size: number };
export type DisplayPart = Omit<Message, "Content"> & { Content: unknown; artifact?: ArtifactView };
export type Result = { id: string; runId: string; endpointId: string; type?: string; parts: DisplayPart[] };
export type Grant = { id: string; title: string; destination: string };
export type CanvasNode = { endpointId: string; x: number; y: number };
export type CanvasEdge = { id: string; sourceId: string; destinationId: string; format: Format };
export type Proposal = {
  id: string; sourceMessageId: string; sourceId: string; destinationId: string; edgeId: string | null; status: string;
  digest: string; payload: Envelope; covered: boolean;
};
export type Run = { id: string; endpointId: string; status: string; error: string | null };
export type WorkspaceSession = {
  id: string; name: string; ended: boolean; demo?: boolean; agents: Agent[]; activity: Activity[]; packets: Packet[];
  grants: Grant[]; nodes: CanvasNode[]; edges: CanvasEdge[]; proposals: Proposal[]; results: Result[]; runs: Run[];
  graphRevision: number; sequence: number; capturePaused: boolean; viewport?: { x: number; y: number; zoom: number };
  agentCount?: number; runCount?: number;
};

export type Profile = { name: string; organization: string; email: string };
export type Mapping = { direction: "Request" | "Response"; source: string; destination: string };
export type Deployment = {
  id: string; name: string; kind: "Hosted Agent" | "REST Gateway"; paused: boolean; formats: Format[]; updated: string;
  provider?: string; instructions?: string; reference?: string; referenceIds?: string[]; referenceFiles?: { id: string; name: string }[]; method?: string; target?: string;
  mappings?: Mapping[]; outputSchema?: Record<string, unknown>; slug?: string; url?: string; revision?: number;
  release?: number | null; tested?: boolean; releases?: { number: number; revision: number; createdAt: string }[];
};
export const workspaceKinds = ["personal", "organization"] as const;
export const consentModes = ["ask", "allow", "deny"] as const;
export type ConsentPolicyMode = typeof consentModes[number];
export type ConsentPolicies = {
  transfer: ConsentPolicyMode;
  location: ConsentPolicyMode;
  binary: ConsentPolicyMode;
  identity: ConsentPolicyMode;
};
export const defaultConsentPolicies: ConsentPolicies = {
  transfer: "ask",
  location: "ask",
  binary: "ask",
  identity: "ask",
};
export const consentPoliciesSchema = z.object({
  transfer: z.enum(consentModes),
  location: z.enum(consentModes),
  binary: z.enum(consentModes),
  identity: z.enum(consentModes),
});
export type WorkspaceSummary = {
  id: string; name: string; kind: typeof workspaceKinds[number]; description: string;
  role: "owner" | "member"; configured: boolean; logoUrl?: string;
};
export const workspaceHeader = "X-Verbind-Workspace";
export const workspaceLogoLimit = 1024 * 1024;
export type Workspace = {
  id: string; activeId: string; sessions: WorkspaceSession[]; deployments: Deployment[]; profile: Profile;
  directory: Agent[]; credentialUrls: string[]; guest: boolean; spaces: WorkspaceSummary[];
  policies: ConsentPolicies; modelAvailable?: boolean;
};

export const emptyProfile: Profile = { name: "", organization: "", email: "" };
export function emptySession(id = "", name = "New Session"): WorkspaceSession {
  return {
    id, name, ended: false, agents: [], activity: [], packets: [], grants: [], nodes: [], edges: [], proposals: [],
    results: [], runs: [], graphRevision: 0, sequence: 0, capturePaused: false,
  };
}
export const emptyWorkspace: Workspace = {
  id: "", activeId: "", sessions: [], deployments: [], profile: emptyProfile, directory: [], credentialUrls: [], guest: false, spaces: [],
  policies: defaultConsentPolicies, modelAvailable: false,
};

export const plainText = (Content: string): Envelope => ({ Format: "text", Subformat: "English", Content });
export const isEnvelope = (value: unknown): value is Envelope => envelopeSchema.safeParse(value).success;
const uuid = z.uuid();
const shortText = z.string().trim().min(1).max(120);
const url = z.string().trim().min(1).max(2000);
const profile = z.object({ name: z.string().trim().max(100), organization: z.string().trim().max(100), email: z.union([z.email(), z.literal("")]) });
export const mappingSchema = z.object({
  direction: z.enum(["Request", "Response"]), source: z.string().max(300), destination: z.string().max(300),
});
export const studioDraftSchema = z.object({
  id: uuid.optional(), revision: z.number().int().positive().optional(),
  name: shortText, kind: z.enum(["Hosted Agent", "REST Gateway"]), formats: z.array(formatSchema).min(1).max(6),
  provider: z.enum(["SmolLM2", "Qwen2.5"]).optional(), instructions: z.string().max(12000).optional(),
  referenceIds: z.array(uuid).max(10).optional(), outputSchema: z.record(z.string(), z.unknown()).optional(),
  method: z.enum(["GET", "POST", "PUT", "PATCH"]).optional(), target: url.optional(),
  mappings: z.array(mappingSchema).max(50).optional(),
});
export type StudioDraft = z.infer<typeof studioDraftSchema>;
export const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("demo"), commandId: uuid }),
  z.object({ type: z.literal("workspace.configure"), mode: z.enum(["initial", "new", "edit"]), commandId: uuid,
    name: z.string().trim().min(1).max(80), kind: z.enum(workspaceKinds), description: z.string().trim().max(280),
    logo: z.object({ mime: z.enum(["image/png", "image/jpeg", "image/webp"]), data: z.base64().max(Math.ceil(workspaceLogoLimit / 3) * 4) }).nullable().optional(),
  }),
  z.object({ type: z.literal("workspace.delete"), workspaceId: uuid }),
  z.object({ type: z.literal("workspace.policies"), policies: consentPoliciesSchema }),
  z.object({ type: z.literal("session.create"), name: shortText.optional() }),
  z.object({ type: z.literal("session.rename"), sessionId: uuid, name: shortText }),
  z.object({ type: z.literal("session.end"), sessionId: uuid }),
  z.object({ type: z.literal("session.delete"), sessionId: uuid }),
  z.object({ type: z.literal("capture.set"), sessionId: uuid, paused: z.boolean() }),
  z.object({ type: z.literal("profile.save"), profile }),
  z.object({ type: z.literal("credential.set"), url, token: z.string().trim().min(1).max(8192).optional(), header: shortText.optional() }),
  z.object({
    type: z.literal("agent.connect"), sessionId: uuid, url: url.optional(), endpointId: uuid.optional(),
    x: z.number().min(-100000).max(100000).optional(), y: z.number().min(-100000).max(100000).optional(),
    manifest: z.object({ name: shortText.optional(), description: z.string().max(1000).optional(), formats: z.array(formatSchema).max(6), address: shortText.optional(), textFrames: z.boolean().optional() }).optional(),
    token: z.string().trim().min(1).max(8192).optional(),
  }).refine((value) => Boolean(value.url ?? value.endpointId), "Choose an endpoint"),
  z.object({ type: z.literal("agent.disconnect"), sessionId: uuid, endpointId: uuid }),
  z.object({ type: z.literal("agent.update"), endpointId: uuid, name: shortText, description: z.string().trim().max(1000).optional(), formats: z.array(formatSchema).min(1).max(6).optional() }),
  z.object({ type: z.literal("agent.delete"), endpointId: uuid }),
  z.object({ type: z.literal("agent.discover"), endpointId: uuid }),
  z.object({ type: z.literal("canvas.viewport"), sessionId: uuid, viewport: z.object({ x: z.number().min(-100000).max(100000), y: z.number().min(-100000).max(100000), zoom: z.number().min(.25).max(2) }) }),
  z.object({ type: z.literal("node.move"), sessionId: uuid, endpointId: uuid, revision: z.number().int().min(0), x: z.number().min(-100000).max(100000), y: z.number().min(-100000).max(100000) }),
  z.object({ type: z.literal("canvas.layout"), sessionId: uuid, revision: z.number().int().min(0), positions: z.array(z.object({
    endpointId: uuid, x: z.number().min(-100000).max(100000), y: z.number().min(-100000).max(100000),
  })).min(1).max(100).refine((positions) => new Set(positions.map(({ endpointId }) => endpointId)).size === positions.length, "Positions must identify different nodes") }),
  z.object({ type: z.literal("route.create"), sessionId: uuid, sourceId: uuid, destinationId: uuid, format: formatSchema, revision: z.number().int().min(0) }),
  z.object({ type: z.literal("route.remove"), sessionId: uuid, edgeId: uuid, revision: z.number().int().min(0) }),
  z.object({
    type: z.literal("run.create"), sessionId: uuid, endpointId: uuid, commandId: uuid, envelope: envelopeSchema,
    confirmedSensitive: z.boolean().optional(), shareIdentity: z.boolean().optional(),
  }),
  z.object({ type: z.literal("run.cancel"), sessionId: uuid, runId: uuid }),
  z.object({
    type: z.literal("transfer.propose"), sessionId: uuid, messageId: uuid, destinationId: uuid,
    position: z.number().int().min(0).max(32), fields: z.array(z.string().max(150)).max(40).optional(),
  }),
  z.object({ type: z.literal("transfer.decide"), sessionId: uuid, proposalId: uuid, digest: z.string().length(64), decision: z.enum(["deny", "once", "session", "grant"]) }),
  z.object({ type: z.literal("grant.revoke"), sessionId: uuid, grantId: uuid }),
  z.object({ type: z.literal("studio.save"), config: studioDraftSchema }),
  z.object({ type: z.literal("studio.test"), id: uuid, revision: z.number().int().positive(), envelope: envelopeSchema }),
  z.object({ type: z.literal("studio.publish"), id: uuid, revision: z.number().int().positive() }),
  z.object({ type: z.literal("studio.pause"), id: uuid, paused: z.boolean() }),
  z.object({ type: z.literal("studio.rollback"), id: uuid, release: z.number().int().positive() }),
  z.object({ type: z.literal("studio.token"), id: uuid, revokeOnly: z.boolean().optional() }),
  z.object({ type: z.literal("studio.delete"), id: uuid }),
]);
export type Command = z.infer<typeof commandSchema>;

export type CommandResult = {
  id?: string; workspaceId?: string; sessionId?: string; runId?: string; proposal?: Proposal; deployment?: Deployment;
  output?: Envelope; references?: string[]; token?: string; demo?: { receiptId: string; destinationId: string };
};
