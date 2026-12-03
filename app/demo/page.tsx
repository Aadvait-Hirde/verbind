import type { Metadata } from "next";
import { Demo } from "./demo";

export const metadata: Metadata = { title: "Travel demo" };

export default function DemoPage() {
  return <Demo />;
}
