import "@xyflow/react/dist/style.css";
import { WorkspaceShell } from "./shell";

export default function Layout({ children }: LayoutProps<"/workspace">) {
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
