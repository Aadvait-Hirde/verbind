import { WorkspaceSetup } from "../setup";

export const metadata = { title: "Workspace settings" };

export default function Page() {
  return <WorkspaceSetup mode="edit" />;
}
