"use client";

import { Command } from "cmdk";
import { Globe, Maximize, Plus, Workflow } from "lucide-react";
import { useEffect, useState } from "react";
import type { Agent, Format } from "../model";
import { useWorkspace } from "../state";

export function CanvasCommandPalette({
  open,
  onClose,
  filterFormat,
  dropPosition,
  onSelectAgent,
  onConnectUrl,
  onTidyUp,
  onFitView,
  onOpenConnectDialog,
}: {
  open: boolean;
  onClose: () => void;
  filterFormat?: Format;
  dropPosition?: { x: number; y: number };
  onSelectAgent: (agent: Agent, position?: { x: number; y: number }) => void;
  onConnectUrl: (url: string, position?: { x: number; y: number }) => void;
  onTidyUp: () => void;
  onFitView: () => void;
  onOpenConnectDialog: (draftUrl?: string) => void;
}) {
  const { workspace, session } = useWorkspace();
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const connectedIds = new Set(session.agents.map((a) => a.id));
  const candidates = workspace.directory.filter((agent) => {
    if (filterFormat && !agent.formats.includes(filterFormat)) return false;
    return true;
  });
  const looksLikeUrl = /^(https?|wss?):\/\/\S+$/i.test(search.trim());

  return (
    <div className="cmdk-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <Command className="cmdk-dialog" label="Canvas quick actions">
        <div className="cmdk-input-wrap">
          <Command.Input
            autoFocus
            value={search}
            onValueChange={setSearch}
            placeholder={filterFormat ? `Add agent supporting ${filterFormat}…` : "Search agents, paste endpoint URL, or run an action…"}
          />
        </div>
        <Command.List className="cmdk-list">
          <Command.Empty className="cmdk-empty">
            {looksLikeUrl ? "Press Enter to connect this URL." : "No matching agents or actions."}
          </Command.Empty>

          {looksLikeUrl && (
            <Command.Group heading="Connect Endpoint">
              <Command.Item
                value={`connect ${search.trim()}`}
                onSelect={() => {
                  onConnectUrl(search.trim(), dropPosition);
                  setSearch("");
                  onClose();
                }}
              >
                <Globe size={15} aria-hidden="true" />
                <span>Connect <strong>{search.trim()}</strong></span>
              </Command.Item>
            </Command.Group>
          )}

          {candidates.length > 0 && (
            <Command.Group heading={filterFormat ? `Compatible with ${filterFormat}` : "Workspace Agents"}>
              {candidates.map((agent) => {
                const alreadyOnCanvas = connectedIds.has(agent.id);
                return (
                  <Command.Item
                    key={agent.id}
                    value={`${agent.name} ${agent.description} ${agent.transport} ${agent.formats.join(" ")}`}
                    onSelect={() => {
                      onSelectAgent(agent, dropPosition);
                      setSearch("");
                      onClose();
                    }}
                  >
                    <Globe size={15} aria-hidden="true" />
                    <div className="cmdk-item-copy">
                      <strong>{agent.name}</strong>
                      <small>{agent.description || agent.url}</small>
                    </div>
                    <span className="cmdk-item-meta mono">
                      {alreadyOnCanvas ? "On canvas" : agent.transport}
                    </span>
                  </Command.Item>
                );
              })}
            </Command.Group>
          )}

          {!filterFormat && (
            <Command.Group heading="Canvas">
              <Command.Item
                value="connect new endpoint url manifest"
                onSelect={() => {
                  const draft = search.trim();
                  setSearch("");
                  onClose();
                  onOpenConnectDialog(draft.startsWith("http") || draft.startsWith("ws") ? draft : "");
                }}
              >
                <Plus size={15} aria-hidden="true" />
                <span>Connect custom endpoint…</span>
              </Command.Item>
              <Command.Item
                value="tidy up auto arrange layout"
                onSelect={() => {
                  onTidyUp();
                  setSearch("");
                  onClose();
                }}
              >
                <Workflow size={15} aria-hidden="true" />
                <span>Tidy up layout</span>
              </Command.Item>
              <Command.Item
                value="fit view center agents"
                onSelect={() => {
                  onFitView();
                  setSearch("");
                  onClose();
                }}
              >
                <Maximize size={15} aria-hidden="true" />
                <span>Fit agents to view</span>
              </Command.Item>
            </Command.Group>
          )}
        </Command.List>
      </Command>
    </div>
  );
}
