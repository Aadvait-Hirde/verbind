import { sql } from "drizzle-orm";
import { boolean, customType, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { ConsentPolicies, Deployment, Envelope, Format, Mapping } from "../lib/verbind/contracts";

const id = () => uuid("id").defaultRandom().primaryKey();
const created = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const workspaces = pgTable("workspaces", {
  id: id(), name: text("name").notNull().default("Workspace"), guestDigest: text("guest_digest").unique(),
  kind: text("kind").$type<"personal" | "organization">().notNull().default("personal"),
  description: text("description").notNull().default(""), configuredAt: timestamp("configured_at", { withTimezone: true }),
  consentPolicies: jsonb("consent_policies").$type<ConsentPolicies>().notNull().default({ transfer: "ask", location: "ask", binary: "ask", identity: "ask" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }), createdAt: created(),
});

export const workspaceMembers = pgTable("workspace_members", {
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(), role: text("role").$type<"owner" | "member">().notNull().default("owner"),
}, (t) => [primaryKey({ columns: [t.workspaceId, t.userId] }), index().on(t.userId)]);

const logoBytes = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });
export const workspaceLogos = pgTable("workspace_logos", {
  workspaceId: uuid("workspace_id").primaryKey().references(() => workspaces.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(), digest: text("digest").notNull(), bytes: logoBytes("bytes").notNull(),
});

export const identityProfiles = pgTable("identity_profiles", {
  workspaceId: uuid("workspace_id").primaryKey().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(), organization: text("organization").notNull(), email: text("email").notNull(),
});

export const workSessions = pgTable("work_sessions", {
  id: id(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(), ended: boolean("ended").notNull().default(false), demo: boolean("demo").notNull().default(false),
  capturePaused: boolean("capture_paused").notNull().default(false),
  viewport: jsonb("viewport").$type<{ x: number; y: number; zoom: number }>(),
  graphRevision: integer("graph_revision").notNull().default(0), eventSequence: integer("event_sequence").notNull().default(0),
  createdAt: created(),
}, (t) => [unique().on(t.workspaceId, t.id), index().on(t.workspaceId, t.createdAt)]);

export const studioProjects = pgTable("studio_projects", {
  id: id(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(), slug: text("slug").notNull().unique(), kind: text("kind").$type<Deployment["kind"]>().notNull(),
  currentRevision: integer("current_revision").notNull().default(1), activeRelease: integer("active_release"),
  paused: boolean("paused").notNull().default(false), updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [unique().on(t.workspaceId, t.name), index().on(t.workspaceId, t.updatedAt)]);

export type StudioConfig = {
  formats: Format[]; provider?: string; instructions?: string; outputSchema?: Record<string, unknown>;
  referenceIds?: string[]; method?: string; target?: string; mappings?: Mapping[];
};

export const studioRevisions = pgTable("studio_revisions", {
  projectId: uuid("project_id").notNull().references(() => studioProjects.id, { onDelete: "cascade" }),
  version: integer("version").notNull(), config: jsonb("config").$type<StudioConfig>().notNull(),
  testedAt: timestamp("tested_at", { withTimezone: true }), createdAt: created(),
}, (t) => [primaryKey({ columns: [t.projectId, t.version] })]);

export const deploymentReleases = pgTable("deployment_releases", {
  projectId: uuid("project_id").notNull().references(() => studioProjects.id, { onDelete: "cascade" }),
  number: integer("number").notNull(), revision: integer("revision").notNull(), createdAt: created(),
}, (t) => [
  primaryKey({ columns: [t.projectId, t.number] }),
  foreignKey({ columns: [t.projectId, t.revision], foreignColumns: [studioRevisions.projectId, studioRevisions.version] }),
]);

export const endpointAccessTokens = pgTable("endpoint_access_tokens", {
  id: id(), projectId: uuid("project_id").notNull().references(() => studioProjects.id, { onDelete: "cascade" }),
  digest: text("digest").notNull().unique(), revokedAt: timestamp("revoked_at", { withTimezone: true }), createdAt: created(),
});

export const agentEndpoints = pgTable("agent_endpoints", {
  id: id(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  url: text("url").notNull(), name: text("name").notNull(), description: text("description").notNull().default(""),
  transport: text("transport").$type<"HTTPS" | "WebSocket" | "AMQP">().notNull(),
  source: text("source").$type<"External" | "Demo" | "Studio">().notNull(),
  studioProjectId: uuid("studio_project_id").references(() => studioProjects.id, { onDelete: "cascade" }),
  catalogKey: text("catalog_key"), binding: jsonb("binding").$type<{ address?: string; textFrames?: boolean }>().notNull().default({}),
  createdAt: created(),
}, (t) => [unique().on(t.workspaceId, t.id), unique().on(t.workspaceId, t.url), index().on(t.workspaceId, t.createdAt)]);

export const capabilitySnapshots = pgTable("capability_snapshots", {
  id: id(), endpointId: uuid("endpoint_id").notNull().references(() => agentEndpoints.id, { onDelete: "cascade" }),
  formats: jsonb("formats").$type<Format[]>().notNull(), origin: text("origin").notNull(),
  verified: boolean("verified").notNull().default(false), expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}), createdAt: created(),
}, (t) => [index().on(t.endpointId, t.createdAt)]);

export const credentialVersions = pgTable("credential_versions", {
  id: id(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  endpointUrl: text("endpoint_url").notNull(), kind: text("kind").$type<"bearer" | "api-key">().notNull(),
  header: text("header").notNull(), ciphertext: text("ciphertext").notNull(), keyVersion: text("key_version").notNull(),
  retiredAt: timestamp("retired_at", { withTimezone: true }), createdAt: created(),
}, (t) => [uniqueIndex("active_credential_per_url").on(t.workspaceId, t.endpointUrl).where(sql`${t.retiredAt} is null`)]);

export const agentConnections = pgTable("agent_connections", {
  sessionId: uuid("session_id").notNull(), endpointId: uuid("endpoint_id").notNull(), workspaceId: uuid("workspace_id").notNull(),
  status: text("status").notNull().default("ready"), peerTokens: text("peer_tokens"), generation: integer("generation").notNull().default(0), createdAt: created(),
}, (t) => [
  primaryKey({ columns: [t.sessionId, t.endpointId] }),
  foreignKey({ columns: [t.workspaceId, t.sessionId], foreignColumns: [workSessions.workspaceId, workSessions.id] }).onDelete("cascade"),
  foreignKey({ columns: [t.workspaceId, t.endpointId], foreignColumns: [agentEndpoints.workspaceId, agentEndpoints.id] }).onDelete("cascade"),
]);

export const canvasNodes = pgTable("canvas_nodes", {
  sessionId: uuid("session_id").notNull(), endpointId: uuid("endpoint_id").notNull(),
  x: integer("x").notNull(), y: integer("y").notNull(),
}, (t) => [
  primaryKey({ columns: [t.sessionId, t.endpointId] }),
  foreignKey({ columns: [t.sessionId, t.endpointId], foreignColumns: [agentConnections.sessionId, agentConnections.endpointId] }).onDelete("cascade"),
]);

export const canvasEdges = pgTable("canvas_edges", {
  id: id(), sessionId: uuid("session_id").notNull(), sourceId: uuid("source_id").notNull(), destinationId: uuid("destination_id").notNull(),
  format: text("format").$type<Format>().notNull(), createdAt: created(),
}, (t) => [
  unique().on(t.sessionId, t.sourceId, t.destinationId, t.format),
  foreignKey({ columns: [t.sessionId, t.sourceId], foreignColumns: [agentConnections.sessionId, agentConnections.endpointId] }).onDelete("cascade"),
  foreignKey({ columns: [t.sessionId, t.destinationId], foreignColumns: [agentConnections.sessionId, agentConnections.endpointId] }).onDelete("cascade"),
]);

export const artifacts = pgTable("artifacts", {
  id: id(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  storageKey: text("storage_key").notNull().unique(), name: text("name").notNull(), mime: text("mime").notNull(),
  size: integer("size").notNull(), digest: text("digest").notNull(), createdAt: created(),
}, (t) => [index().on(t.workspaceId, t.createdAt)]);

export const runs = pgTable("runs", {
  id: id(), sessionId: uuid("session_id").notNull(), endpointId: uuid("endpoint_id").notNull(),
  commandId: uuid("command_id").notNull(), status: text("status").notNull().default("queued"),
  sourceLabel: text("source_label").notNull().default("Client"), error: text("error"), release: integer("release"),
  createdAt: created(), finishedAt: timestamp("finished_at", { withTimezone: true }),
}, (t) => [
  unique().on(t.sessionId, t.commandId), index().on(t.sessionId, t.createdAt),
  foreignKey({ columns: [t.sessionId, t.endpointId], foreignColumns: [agentConnections.sessionId, agentConnections.endpointId] }).onDelete("cascade"),
]);

export const runAttempts = pgTable("run_attempts", {
  runId: uuid("run_id").primaryKey().references(() => runs.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }), outcome: text("outcome"),
});

export const nlipMessages = pgTable("nlip_messages", {
  id: id(), runId: uuid("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  direction: text("direction").$type<"REQ" | "RES">().notNull(), messageType: text("message_type"),
  createdAt: created(),
}, (t) => [unique().on(t.runId, t.direction)]);

export const messageParts = pgTable("message_parts", {
  messageId: uuid("message_id").notNull().references(() => nlipMessages.id, { onDelete: "cascade" }),
  position: integer("position").notNull(), format: text("format").$type<Format>().notNull(), subformat: text("subformat").notNull(),
  label: text("label"), content: jsonb("content"), artifactId: uuid("artifact_id").references(() => artifacts.id, { onDelete: "set null" }),
}, (t) => [primaryKey({ columns: [t.messageId, t.position] }), index().on(t.artifactId)]);

export const sessionEvents = pgTable("session_events", {
  sessionId: uuid("session_id").notNull().references(() => workSessions.id, { onDelete: "cascade" }),
  sequence: integer("sequence").notNull(), type: text("type").notNull(), title: text("title").notNull(),
  detail: text("detail").notNull().default(""), status: text("status").notNull().default(""), runId: uuid("run_id").references(() => runs.id, { onDelete: "set null" }), createdAt: created(),
}, (t) => [primaryKey({ columns: [t.sessionId, t.sequence] })]);

export const packetRecords = pgTable("packet_records", {
  id: id(), runId: uuid("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  direction: text("direction").$type<"REQ" | "RES">().notNull(), transport: text("transport").notNull(),
  route: text("route").notNull(), size: integer("size").notNull(), elapsed: integer("elapsed"),
  valid: boolean("valid").notNull(), headers: jsonb("headers").$type<Record<string, string>>(), envelope: jsonb("envelope"),
  createdAt: created(),
}, (t) => [index().on(t.runId, t.createdAt)]);

export const transferProposals = pgTable("transfer_proposals", {
  id: id(), sessionId: uuid("session_id").notNull().references(() => workSessions.id, { onDelete: "cascade" }),
  edgeId: uuid("edge_id").references(() => canvasEdges.id, { onDelete: "set null" }),
  sourceMessageId: uuid("source_message_id").notNull().references(() => nlipMessages.id, { onDelete: "cascade" }),
  sourceId: uuid("source_id").notNull(), destinationId: uuid("destination_id").notNull(),
  payload: jsonb("payload").$type<Envelope>().notNull(), digest: text("digest").notNull(),
  destinationUrl: text("destination_url").notNull(), scope: text("scope").notNull(),
  status: text("status").notNull().default("pending"), createdAt: created(),
}, (t) => [unique().on(t.sessionId, t.sourceMessageId, t.destinationId, t.digest), index().on(t.sessionId, t.createdAt)]);

export const consentGrants = pgTable("consent_grants", {
  id: id(), sessionId: uuid("session_id").notNull().references(() => workSessions.id, { onDelete: "cascade" }),
  sourceId: uuid("source_id").notNull(), destinationId: uuid("destination_id").notNull(), scope: text("scope").notNull(),
  title: text("title").notNull(), revokedAt: timestamp("revoked_at", { withTimezone: true }), createdAt: created(),
}, (t) => [index().on(t.sessionId, t.createdAt)]);

export const consentDecisions = pgTable("consent_decisions", {
  proposalId: uuid("proposal_id").primaryKey().references(() => transferProposals.id, { onDelete: "cascade" }),
  decision: text("decision").notNull(), actor: text("actor").notNull(),
  grantId: uuid("grant_id").references(() => consentGrants.id), createdAt: created(),
});

export const transfers = pgTable("transfers", {
  proposalId: uuid("proposal_id").primaryKey().references(() => transferProposals.id, { onDelete: "cascade" }),
  runId: uuid("run_id").notNull().unique().references(() => runs.id, { onDelete: "cascade" }),
});

export const quotaBuckets = pgTable("quota_buckets", {
  key: text("key").notNull(), minute: timestamp("minute", { withTimezone: true }).notNull(),
  count: integer("count").notNull().default(1),
}, (t) => [primaryKey({ columns: [t.key, t.minute] }), index().on(t.minute)]);

export const artifactSections = pgTable("artifact_sections", {
  artifactId: uuid("artifact_id").notNull().references(() => artifacts.id, { onDelete: "cascade" }),
  position: integer("position").notNull(), body: text("body").notNull(),
}, (t) => [
  primaryKey({ columns: [t.artifactId, t.position] }),
  index("artifact_sections_text_search").using("gin", sql`to_tsvector('simple', ${t.body})`),
]);
