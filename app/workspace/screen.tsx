"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { CanvasSkeleton, Skeleton, TableSkeleton } from "../design-system/primitives";
import { useWorkspace } from "./state";

export function WorkspaceScreen({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { loading, workspace } = useWorkspace();

  if (loading) {
    const isCanvas = pathname === "/workspace";
    return (
      <div className="stack-form" aria-busy="true" aria-label="Loading workspace">
        <div className="page-heading">
          <Skeleton width={230} height={34} />
          <div className="row-between">
            <Skeleton width={104} height={32} />
            <Skeleton width={32} height={32} />
          </div>
        </div>
        {isCanvas ? <CanvasSkeleton /> : <TableSkeleton rows={6} />}
      </div>
    );
  }

  if (workspace.id) return <div key={workspace.id}>{children}</div>;

  return (
    <div className="empty-state">
      <h1>Open Workspace</h1>
      <p>Sign in to connect agents, or launch the live disruption demo.</p>
      <span className="empty-actions">
        <Link href="/sign-in" className="button button-primary">Sign In</Link>
        <Link href="/demo" className="button">Try Live Demo</Link>
      </span>
    </div>
  );
}
