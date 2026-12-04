import { Suspense } from "react";
import { WorkspaceScreen } from "../screen";
import { WireInspector } from "../wire";

export const metadata = { title: "Wire Inspector" };
export const instant = false;

export default function Page() {
  return <WorkspaceScreen><Suspense fallback={<p role="status">Loading packets…</p>}><WireInspector /></Suspense></WorkspaceScreen>;
}
