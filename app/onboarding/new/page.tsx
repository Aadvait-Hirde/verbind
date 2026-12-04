import { WorkspaceSetup } from "../setup";

export const metadata = { title: "Create a workspace" };

export default function Page() {
  return <WorkspaceSetup mode="new" />;
}
