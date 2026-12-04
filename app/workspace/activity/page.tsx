import { WorkspaceScreen } from "../screen";
import { Workbench } from "../workbench";

export const metadata = { title: "Activity" };
export const instant = false;

export default function Page() {
  return <WorkspaceScreen><Workbench activity /></WorkspaceScreen>;
}
