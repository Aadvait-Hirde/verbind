"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useWorkspace } from "./state";

export function WorkspaceScreen({ children }: { children: ReactNode }) {
  const { loading, workspace } = useWorkspace();
  if (loading) return <p role="status">Loading workspace…</p>;
  if (workspace.id) return <div key={workspace.id}>{children}</div>;
  return <div className="empty-state"><h1>Open workspace</h1><p>Sign in to connect agents, or start the travel demo.</p>
    <span className="empty-actions"><Link href="/sign-in" className="button button-primary">Sign in</Link><Link href="/demo" className="button">Try the travel demo</Link></span>
  </div>;
}
