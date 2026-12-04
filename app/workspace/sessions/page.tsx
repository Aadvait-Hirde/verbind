import { WorkspaceScreen } from "../screen";
import { Sessions } from "../sessions";

export const metadata = { title: "Sessions" };
export const instant = false;

export default function Page() {
  return <WorkspaceScreen><Sessions /></WorkspaceScreen>;
}
