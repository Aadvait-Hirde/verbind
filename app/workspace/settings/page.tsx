import { WorkspaceScreen } from "../screen";
import { WorkspaceSettings } from "../settings";

export const metadata = { title: "Settings" };
export const instant = false;

export default function Page() {
  return <WorkspaceScreen><WorkspaceSettings /></WorkspaceScreen>;
}
