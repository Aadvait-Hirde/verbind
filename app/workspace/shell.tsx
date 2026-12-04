"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  Activity, Blocks, Check, ChevronDown, ChevronsUpDown, Ellipsis, Globe, LayoutGrid,
  ListTree, LogIn, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Plus, Radio, RotateCcw,
  Settings, SlidersHorizontal, UploadCloud, X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Toaster } from "sonner";
import { authClient } from "@/utils/auth-client";
import { Brand } from "../_components/brand";
import { IconButton, WorkspaceMark } from "../design-system/primitives";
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

const SIDEBAR_EASE = [0.22, 1, 0.36, 1] as const;
const SIDEBAR_EVENT = "verbind-sidebar-change";

function subscribeSidebar(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(SIDEBAR_EVENT, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(SIDEBAR_EVENT, notify);
  };
}

function readSidebarCollapsed() {
  try {
    return window.localStorage.getItem("verbind-sidebar-collapsed") === "1";
  } catch {
    return false;
  }
}

export function WorkspaceShell({ children }: { children: ReactNode }) {
  return <WorkspaceProvider><Shell>{children}</Shell></WorkspaceProvider>;
}

function WorkspaceDropdown({ collapsed }: { collapsed: boolean }) {
  const router = useRouter();
  const { user, workspace, selectWorkspace } = useWorkspace();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeWorkspace = workspace.spaces.find(({ id }) => id === workspace.id);
  const workspaceName = workspace.guest ? "Travel Ops" : activeWorkspace?.name ?? "Workspace";

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`ws-switcher${collapsed ? " ws-switcher-collapsed" : ""}`}>
      <button
        type="button"
        className={`ws-switcher-trigger${open ? " ws-switcher-trigger-open" : ""}`}
        aria-expanded={open}
        aria-haspopup="menu"
        title={collapsed ? workspaceName : undefined}
        onClick={() => setOpen((prev) => !prev)}
      >
        <WorkspaceMark logoUrl={activeWorkspace?.logoUrl} />
        {!collapsed && (
          <>
            <span className="ws-switcher-copy">
              <span className="ws-switcher-name">{workspaceName}</span>
            </span>
            <ChevronsUpDown size={14} strokeWidth={1.75} className="ws-switcher-chevron" aria-hidden="true" />
          </>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            className="ws-switcher-menu"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -3, scale: 0.98 }}
            transition={{ duration: 0.18, ease: SIDEBAR_EASE }}
          >
            {user && workspace.spaces.length > 0 && (
              <>
                <span className="ws-menu-heading">Workspaces</span>
                <div className="ws-menu-list">
                  {workspace.spaces.map((item) => {
                    const active = item.id === workspace.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        className={`ws-menu-workspace${active ? " ws-menu-workspace-active" : ""}`}
                        onClick={() => {
                          setOpen(false);
                          selectWorkspace(item.id);
                          router.push("/workspace");
                        }}
                      >
                        <WorkspaceMark logoUrl={item.logoUrl} />
                        <span className="ws-menu-workspace-info">
                          <span className="ws-menu-workspace-title">{item.name}</span>
                          <span className="ws-menu-workspace-role">{item.role === "owner" ? "Owner" : "Member"} · {item.kind === "organization" ? "Organization" : "Personal"}</span>
                        </span>
                        {active && <Check size={14} strokeWidth={2.1} className="ws-menu-check" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
                <div className="menu-sep" role="separator" />
              </>
            )}

            <div className="ws-menu-actions">
              {user ? (
                <>
                  {activeWorkspace?.role === "owner" && (
                    <Link
                      role="menuitem"
                      href="/workspace/settings"
                      onClick={() => setOpen(false)}
                    >
                      <SlidersHorizontal size={14} strokeWidth={1.7} aria-hidden="true" />
                      <span>Workspace Settings</span>
                    </Link>
                  )}
                  <Link
                    role="menuitem"
                    href="/onboarding/new"
                    onClick={() => setOpen(false)}
                  >
                    <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Create Workspace</span>
                  </Link>
                </>
              ) : (
                <>
                  <Link role="menuitem" href="/demo" onClick={() => setOpen(false)}>
                    <RotateCcw size={14} strokeWidth={1.7} aria-hidden="true" />
                    <span>Restart Travel Demo</span>
                  </Link>
                  <Link role="menuitem" href="/sign-in" onClick={() => setOpen(false)}>
                    <LogIn size={14} strokeWidth={1.7} aria-hidden="true" />
                    <span>Sign In</span>
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user, workspace, session, connectOpen, setConnectOpen, setEndpointDraft, loading, error, clearError,
  } = useWorkspace();
  const [menuOpen, setMenuOpen] = useState(false);
  const collapsed = useSyncExternalStore(subscribeSidebar, readSidebarCollapsed, () => false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [endpoint, setEndpoint] = useState("");
  const accountRef = useRef<HTMLDivElement>(null);

  const displayName = workspace.profile.name || user?.name || "Guest";
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();

  function toggleCollapsed() {
    try {
      window.localStorage.setItem("verbind-sidebar-collapsed", collapsed ? "0" : "1");
      window.dispatchEvent(new Event(SIDEBAR_EVENT));
    } catch {}
  }

  useEffect(() => {
    if (loading || pathname !== "/workspace" || window.location.hash !== "#connect") return;
    window.history.replaceState(null, "", pathname);
    if (session.id) setConnectOpen(true);
    else router.push("/sign-in");
  }, [loading, pathname, router, session.id, setConnectOpen]);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) setAccountOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      setAccountOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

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

  return (
    <div className={`workspace-shell${collapsed ? " workspace-shell-collapsed" : ""}`}>
      <motion.aside
        className={`workspace-sidebar${menuOpen ? " sidebar-open" : ""}${collapsed ? " sidebar-collapsed" : ""}`}
        animate={{ width: collapsed ? 68 : 228 }}
        transition={{ duration: 0.3, ease: SIDEBAR_EASE }}
      >
        <div className="sidebar-brand">
          {collapsed ? (
            <Link href="/workspace" className="sidebar-mark-link" title="Verbind">
              <Image src="/brand/logo-mark-black.png" width={24} height={24} alt="Verbind" unoptimized />
            </Link>
          ) : (
            <Brand href="/workspace" />
          )}
          <IconButton
            size="small"
            className="sidebar-collapse-btn"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggleCollapsed}
          >
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </IconButton>
          <IconButton size="small" className="sidebar-close" aria-label="Close workspace menu" onClick={() => setMenuOpen(false)}>
            <X />
          </IconButton>
        </div>

        <WorkspaceDropdown collapsed={collapsed} />

        <nav aria-label="Workspace" className="sidebar-nav">
          {workspaceLinks.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href === "/workspace" && pathname === "/workspace/activity");
            return (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                aria-current={active ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                <Icon size={16} strokeWidth={1.65} aria-hidden="true" />
                {!collapsed && <span>{label}</span>}
              </Link>
            );
          })}
        </nav>

        <div ref={accountRef} className="account-menu">
          <button
            type="button"
            className="account-trigger"
            aria-expanded={accountOpen}
            title={collapsed ? displayName : undefined}
            onClick={() => setAccountOpen((prev) => !prev)}
          >
            <span className="avatar">{initials}</span>
            {!collapsed && (
              <>
                <span className="account-trigger-name">{displayName}</span>
                <ChevronDown size={14} className="account-trigger-chevron" aria-hidden="true" />
              </>
            )}
          </button>
          <AnimatePresence>
            {accountOpen && (
              <motion.div
                role="menu"
                className="menu-popover account-popover"
                initial={{ opacity: 0, y: 4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 3, scale: 0.98 }}
                transition={{ duration: 0.16, ease: SIDEBAR_EASE }}
              >
                <Link role="menuitem" href="/workspace/settings" onClick={() => setAccountOpen(false)}>
                  <Settings size={14} aria-hidden="true" /> <span>Settings</span>
                </Link>
                {user ? (
                  <button type="button" role="menuitem" onClick={() => { setAccountOpen(false); void signOut(); }}>
                    <LogOut size={14} aria-hidden="true" /> <span>Sign Out</span>
                  </button>
                ) : (
                  <Link role="menuitem" href="/sign-in" onClick={() => setAccountOpen(false)}>
                    <LogIn size={14} aria-hidden="true" /> <span>Sign In</span>
                  </Link>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.aside>

      {menuOpen && <button className="sidebar-scrim" aria-label="Close workspace menu" onClick={() => setMenuOpen(false)} />}

      <div className="workspace-main">
        <header className="workspace-header">
          <div className="compact-header">
            <Brand href="/workspace" />
            <WorkspaceDropdown collapsed={false} />
            <IconButton aria-expanded={menuOpen} aria-label="Open workspace menu" onClick={() => setMenuOpen(!menuOpen)}>
              <Menu />
            </IconButton>
          </div>
          <div className="endpoint-toolbar">
            <form onSubmit={connect}>
              <label className="field-icon endpoint-field">
                <Globe size={16} aria-hidden="true" />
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

      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            fontFamily: "var(--sans)",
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
