import { Deployments } from "../deployments";
import { WorkspaceScreen } from "../screen";

export const metadata = { title: "Deployments" };
export const instant = false;

export default function Page() {
  return <WorkspaceScreen><Deployments /></WorkspaceScreen>;
}
