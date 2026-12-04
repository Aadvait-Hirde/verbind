import type { Metadata } from "next";
import { Workbench } from "./workbench";
import { WorkspaceScreen } from "./screen";

export const metadata: Metadata = { title: "Workbench" };
// Access to this view depends on the browser's authenticated workspace snapshot.
export const instant = false;

export default function Page() {
  return <WorkspaceScreen><Workbench /></WorkspaceScreen>;
}
