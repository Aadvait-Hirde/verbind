import type { Metadata } from "next";
import { Workbench } from "./workbench";

export const metadata: Metadata = { title: "Workbench" };

export default function Page() {
  return <Workbench />;
}
