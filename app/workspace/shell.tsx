"use client";

import {
  Activity, Blocks, Check, ChevronDown, ChevronsUpDown, Ellipsis, Globe, LayoutGrid,
  ListTree, LogIn, LogOut, Menu, Pencil, Radio, Settings, Trash2, UploadCloud, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Toaster, toast } from "sonner";
import { authClient } from "@/utils/auth-client";
import { Brand } from "../_components/brand";
import { ConfirmDialog, WorkspaceMark } from "../design-system/primitives";
import { ConnectDialog } from "./connect";
import { WorkspaceProvider, useWorkspace } from "./state";

export const workspaceLinks = [
  { href: "/workspace", label: "Workbench", icon: LayoutGrid },
  { href: "/workspace/directory", label: "Directory", icon: ListTree },
  { href: "/workspace/sessions", label: "Sessions", icon: Activity },
  { href: "/workspace/wire", label: "Wire Inspector", icon: Radio },
  { href: "/workspace/studio", label: "Endpoint Studio", icon: Blocks },
  { href: "/workspace/deployments", label: "Deployments", icon: UploadCloud },
  { href: "/workspace/settings", label: "Settings", icon: Settings },
];

export function WorkspaceShell({ children }: { children: ReactNode }) {
  return <WorkspaceProvider><Shell>{children}</Shell></WorkspaceProvider>;
}

function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user, workspace, session, selectSession, selectWorkspace, createSession, command,
    connectOpen, setConnectOpen, setEndpointDraft, loading, error, clearError,
  } = useWorkspace();
  const [menuOpen, setMenuOpen] = useState(false);
  const [endpoint, setEndpoint] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const displayName = workspace.profile.name || user?.name || "Guest";
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  const activeWorkspace = workspace.spaces.find(({ id }) => id === workspace.id);
  const workspaceName = workspace.guest ? "Travel Ops" : activeWorkspace?.name ?? "Workspace";
  const canDeleteSessions = workspace.guest || activeWorkspace?.role === "owner";

  useEffect(() => {
    if (loading || pathname !== "/workspace" || window.location.hash !== "#connect") return;
    window.history.replaceState(null, "", pathname);
    if (session.id) setConnectOpen(true);
    else router.push("/sign-in");
  }, [loading, pathname, router, session.id, setConnectOpen]);

  // Dropdown menus are <details> elements, which stay open until their summary is clicked again.
  // Close them on an outside press, on Escape, and after navigation.
  useEffect(() => {
    const menus = () => document.querySelectorAll<HTMLDetailsElement>(".workspace-shell details[open]");
    function press(event: PointerEvent) {
      for (const menu of menus()) if (!menu.contains(event.target as Node)) menu.open = false;
    }
    function key(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      for (const menu of menus()) menu.open = false;
      setMenuOpen(false);
      setRenamingId(null);
    }
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", press); document.removeEventListener("keydown", key); };
  }, []);

  useEffect(() => {
    for (const menu of document.querySelectorAll<HTMLDetailsElement>(".workspace-shell details[open]")) menu.open = false;
  }, [pathname]);

  function connect(event: FormEvent) {
    event.preventDefault();
    if (!session.id) { router.push("/sign-in"); return; }
    setEndpointDraft(endpoint);
    setConnectOpen(true);
  }

  async function signOut() {
    const result = await authClient.signOut();
    if (!result.error) {
      router.push("/");
      router.refresh();
    }
  }

  async function submitRename(event: FormEvent, sessionId: string) {
    event.preventDefault();
    const trimmed = renameDraft.trim();
    if (!trimmed) { setRenamingId(null); return; }
    setRenamingId(null);
    try {
      await command({ type: "session.rename", sessionId, name: trimmed });
      toast.success("Session renamed");
    } catch {
      /* error toasted by command */
    }
  }

  async function confirmDeleteSession() {
    if (!deleteTarget || deletePending) return;
    setDeletePending(true);
    setDeleteError("");
    try {
      await command({ type: "session.delete", sessionId: deleteTarget.id }, { quiet: true });
      toast.success(`Deleted ${deleteTarget.name}`);
      setDeleteTarget(null);
    } catch (problem) {
      setDeleteError(problem instanceof Error ? problem.message : "Could not delete session.");
    } finally {
      setDeletePending(false);
    }
  }

  const selector = (
    <details className="workspace-selector">
      <summary>
        <WorkspaceMark logoUrl={activeWorkspace?.logoUrl} />
        <span className="workspace-switcher-name">{workspaceName}</span>
        <ChevronsUpDown size={14} aria-hidden="true" />
      </summary>
      <div className="menu-popover">
        {user && (
          <>
            <span className="menu-section-label">Workspaces</span>
            {workspace.spaces.map((item) => (
              <button
                key={item.id}
                type="button"
                className="workspace-option"
                aria-current={item.id === workspace.id ? "true" : undefined}
                onClick={(event) => {
                  event.currentTarget.closest("details")?.removeAttribute("open");
                  selectWorkspace(item.id);
                  router.push("/workspace");
                }}
              >
                <WorkspaceMark logoUrl={item.logoUrl} />
                <span>{item.name}</span>
              </button>
            ))}
            <Link href="/onboarding/new">Create workspace</Link>
            {activeWorkspace?.role === "owner" && (
              <Link href={activeWorkspace.configured ? "/onboarding/manage" : "/onboarding"}>
                {activeWorkspace.configured ? "Workspace settings" : "Set up workspace"}
              </Link>
            )}
          </>
        )}
        {workspace.id && (
          <>
            <span className="menu-section-label">Sessions</span>
            {workspace.sessions.map((item) => (
              <div key={item.id} className="session-item-row">
                {renamingId === item.id ? (
                  <form className="session-inline-form" onSubmit={(event) => void submitRename(event, item.id)}>
                    <input
                      autoFocus
                      aria-label="Rename session"
                      maxLength={120}
                      value={renameDraft}
                      onChange={(event) => setRenameDraft(event.target.value)}
                      onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setRenamingId(null); } }}
                    />
                    <button type="submit" className="icon-button icon-button-small" aria-label="Save name"><Check size={14} /></button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      className="session-select-btn"
                      aria-current={item.id === session.id ? "true" : undefined}
                      onClick={(event) => {
                        event.currentTarget.closest("details")?.removeAttribute("open");
                        selectSession(item.id);
                        router.push("/workspace");
                      }}
                    >
                      <span className={`session-dot${item.ended ? " session-dot-ended" : ""}`} aria-hidden="true" />
                      <span>{item.name}</span>
                    </button>
                    <span className="session-item-actions">
                      {!item.ended && (
                        <button
                          type="button"
                          title="Rename session"
                          aria-label={`Rename ${item.name}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            setRenamingId(item.id);
                            setRenameDraft(item.name);
                          }}
                        >
                          <Pencil size={12} aria-hidden="true" />
                        </button>
                      )}
                      {canDeleteSessions && (
                        <button
                          type="button"
                          className="session-action-danger"
                          title="Delete session"
                          aria-label={`Delete ${item.name}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            event.currentTarget.closest("details")?.removeAttribute("open");
                            setDeleteError("");
                            setDeleteTarget({ id: item.id, name: item.name });
                          }}
                        >
                          <Trash2 size={12} aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </>
                )}
              </div>
            ))}
          </>
        )}
        {!workspace.id ? (
          <Link href="/sign-in">Sign in</Link>
        ) : workspace.guest ? (
          <Link href="/demo">Restart travel demo</Link>
        ) : (
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
              void createSession();
              router.push("/workspace");
            }}
          >
            New session
          </button>
        )}
      </div>
    </details>
  );

  return (
    <div className="workspace-shell">
      <aside className={`workspace-sidebar${menuOpen ? " sidebar-open" : ""}`}>
        <div className="sidebar-brand">
          <Brand />
          <button className="icon-button sidebar-close" aria-label="Close workspace menu" onClick={() => setMenuOpen(false)}><X /></button>
        </div>
        {selector}
        <nav aria-label="Workspace" className="sidebar-nav">
          {workspaceLinks.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href || (href === "/workspace" && pathname === "/workspace/activity") ? "page" : undefined}
              onClick={() => setMenuOpen(false)}
            >
              <Icon size={16} />{label}
            </Link>
          ))}
        </nav>
        <details className="account-menu">
          <summary><span className="avatar">{initials}</span><span>{displayName}</span><ChevronDown size={14} /></summary>
          <div className="menu-popover">
            <Link href="/workspace/settings" onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}><Settings size={15} /> Settings</Link>
            {user ? <button onClick={() => void signOut()}><LogOut size={15} /> Sign out</button> : <Link href="/sign-in"><LogIn size={15} /> Sign in</Link>}
          </div>
        </details>
      </aside>
      {menuOpen && <button className="sidebar-scrim" aria-label="Close workspace menu" onClick={() => setMenuOpen(false)} />}
      <div className="workspace-main">
        <header className="workspace-header">
          <div className="compact-header">
            <Brand />
            {selector}
            <button className="icon-button" aria-expanded={menuOpen} aria-label="Open workspace menu" onClick={() => setMenuOpen(!menuOpen)}><Menu /></button>
          </div>
          <div className="endpoint-toolbar">
            <form onSubmit={connect}>
              <label className="field-icon endpoint-field">
                <Globe size={17} aria-hidden="true" />
                <span className="sr-only">Endpoint URL</span>
                <input inputMode="url" placeholder="Endpoint URL" value={endpoint} onChange={(event) => setEndpoint(event.target.value)} />
              </label>
              <button className="button button-primary">Connect</button>
            </form>
          </div>
        </header>
        <main className="workspace-content">
          {error && <div className="workspace-toast" role="alert">{error}<button className="button button-small" onClick={clearError}>Dismiss</button></div>}
          {children}
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Mobile workspace">
        {[workspaceLinks[0], workspaceLinks[1], workspaceLinks[4]].map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href || (href === "/workspace" && pathname === "/workspace/activity") ? "page" : undefined}
            onClick={() => setMenuOpen(false)}
          >
            <Icon size={18} />{label === "Endpoint Studio" ? "Studio" : label}
          </Link>
        ))}
        <button onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen}><Ellipsis size={18} />More</button>
      </nav>
      {connectOpen && <ConnectDialog key={endpoint} />}
      {deleteTarget && (
        <ConfirmDialog
          title={`Delete ${deleteTarget.name}?`}
          description="This permanently removes the session, its saved routes, messages, traces, and consent audit."
          confirmLabel="Delete session"
          danger
          pending={deletePending}
          error={deleteError}
          onConfirm={() => void confirmDeleteSession()}
          onClose={() => { if (!deletePending) setDeleteTarget(null); }}
        />
      )}
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            fontFamily: "var(--font-sans)",
            borderRadius: "var(--radius-menu)",
            border: "1px solid var(--rule)",
            boxShadow: "var(--shadow-menu)",
            fontSize: "13px",
            background: "var(--panel)",
            color: "var(--ink)",
          },
        }}
      />
    </div>
  );
}
