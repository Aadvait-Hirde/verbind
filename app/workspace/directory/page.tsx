import { Directory } from "../directory";
import { WorkspaceScreen } from "../screen";

export const metadata = { title: "Agent Directory" };
export const instant = false;

export default function Page() {
  return <WorkspaceScreen><Directory /></WorkspaceScreen>;
}
