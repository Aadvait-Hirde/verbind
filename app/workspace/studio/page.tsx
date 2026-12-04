import { WorkspaceScreen } from "../screen";
import { Studio } from "../studio";

export const metadata = { title: "Endpoint Studio" };
export const instant = false;

export default function Page() {
  return <WorkspaceScreen><Studio /></WorkspaceScreen>;
}
