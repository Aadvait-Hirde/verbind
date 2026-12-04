"use client";

import {
  Activity, Blocks, ChevronDown, ChevronsUpDown, CircleHelp, Ellipsis, Globe, LayoutGrid,
  ListTree, LogIn, LogOut, Menu, Radio, Settings, UploadCloud, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { authClient } from "@/utils/auth-client";
import { Brand } from "../_components/brand";
import { WorkspaceMark } from "../design-system/primitives";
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
  const { user, workspace, session, selectSession, selectWorkspace, createSession, connectOpen, setConnectOpen, setEndpointDraft, loading, error, clearError } = useWorkspace();
  const [menuOpen, setMenuOpen] = useState(false);
  const [endpoint, setEndpoint] = useState("");
  const displayName = workspace.profile.name || user?.name || "Guest";
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  const activeWorkspace = workspace.spaces.find(({ id }) => id === workspace.id);
  const workspaceName = workspace.guest ? "Travel Ops" : activeWorkspace?.name ?? "Workspace";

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

  const selector = (
    <details className="workspace-selector">
      <summary><WorkspaceMark logoUrl={activeWorkspace?.logoUrl} /><span className="workspace-switcher-name">{workspaceName}</span><ChevronsUpDown size={14} aria-hidden="true" /></summary>
      <div className="menu-popover">
        {user && <>
          <span className="menu-section-label">Workspaces</span>
          {workspace.spaces.map((item) => <button key={item.id} className="workspace-option" aria-current={item.id === workspace.id ? "true" : undefined} onClick={(event) => {
            event.currentTarget.closest("details")?.removeAttribute("open"); selectWorkspace(item.id); router.push("/workspace");
          }}><WorkspaceMark logoUrl={item.logoUrl} /><span>{item.name}</span></button>)}
          <Link href="/onboarding/new">Create workspace</Link>
          {activeWorkspace?.role === "owner" && <Link href={activeWorkspace.configured ? "/onboarding/manage" : "/onboarding"}>
            {activeWorkspace.configured ? "Workspace settings" : "Set up workspace"}
          </Link>}
        </>}
        {workspace.id && <>
          <span className="menu-section-label">Sessions</span>
          {workspace.sessions.map((item) => <button key={item.id} aria-current={item.id === session.id ? "true" : undefined} onClick={(event) => {
            event.currentTarget.closest("details")?.removeAttribute("open"); selectSession(item.id); router.push("/workspace");
          }}>{item.name}</button>)}
        </>}
        {!workspace.id ? <Link href="/sign-in">Sign in</Link> : workspace.guest ? <Link href="/demo">Restart travel demo</Link>
          : <button onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); createSession(); router.push("/workspace"); }}>New session</button>}
      </div>
    </details>
  );

  return (
    <div className="workspace-shell">
      <aside className={`workspace-sidebar${menuOpen ? " sidebar-open" : ""}`}>
        <div className="sidebar-brand"><Brand /><button className="icon-button sidebar-close" aria-label="Close workspace menu" onClick={() => setMenuOpen(false)}><X /></button></div>
        {selector}
        <nav aria-label="Workspace" className="sidebar-nav">
          {workspaceLinks.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={pathname === href || (href === "/workspace" && pathname === "/workspace/activity") ? "page" : undefined} onClick={() => setMenuOpen(false)}><Icon size={16} />{label}</Link>)}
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
          <div className="compact-header"><Brand />{selector}<button className="icon-button" aria-expanded={menuOpen} aria-label="Open workspace menu" onClick={() => setMenuOpen(!menuOpen)}><Menu /></button></div>
          <div className="endpoint-toolbar">
            <form onSubmit={connect}>
              <label className="field-icon endpoint-field"><Globe size={17} aria-hidden="true" /><span className="sr-only">Endpoint URL</span><input inputMode="url" placeholder="Endpoint URL" value={endpoint} onChange={(event) => setEndpoint(event.target.value)} /></label>
              <button className="button button-primary">Connect</button>
            </form>
            <details className="toolbar-menu"><summary className="icon-button" aria-label="Workspace options"><Ellipsis /></summary><div className="menu-popover"><Link href="/demo"><CircleHelp size={15} /> Travel demo</Link><Link href="/workspace/settings"><Settings size={15} /> Settings</Link></div></details>
          </div>
        </header>
        <main className="workspace-content">
          {error && <div className="workspace-toast" role="alert">{error}<button className="button button-small" onClick={clearError}>Dismiss</button></div>}
          {children}
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Mobile workspace">
        {[workspaceLinks[0], workspaceLinks[1], workspaceLinks[4]].map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={pathname === href || (href === "/workspace" && pathname === "/workspace/activity") ? "page" : undefined} onClick={() => setMenuOpen(false)}><Icon size={18} />{label === "Endpoint Studio" ? "Studio" : label}</Link>)}
        <button onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen}><Ellipsis size={18} />More</button>
      </nav>
      {connectOpen && <ConnectDialog key={endpoint} />}
    </div>
  );
}
