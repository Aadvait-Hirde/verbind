import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Deployments } from "../deployments";
import { Directory } from "../directory";
import { Sessions } from "../sessions";
import { WorkspaceSettings } from "../settings";
import { Studio } from "../studio";
import { WireInspector } from "../wire";
import { Workbench } from "../workbench";

const sections = {
  activity: { title: "Activity", component: Workbench },
  directory: { title: "Agent Directory", component: Directory },
  sessions: { title: "Sessions", component: Sessions },
  wire: { title: "Wire Inspector", component: WireInspector },
  studio: { title: "Endpoint Studio", component: Studio },
  deployments: { title: "Deployments", component: Deployments },
  settings: { title: "Settings", component: WorkspaceSettings },
};

function isSection(section: string): section is keyof typeof sections {
  return Object.hasOwn(sections, section);
}

export function generateStaticParams() {
  return Object.keys(sections).map((section) => ({ section }));
}

export async function generateMetadata({ params }: PageProps<"/workspace/[section]">): Promise<Metadata> {
  const { section } = await params;
  return isSection(section) ? { title: sections[section].title } : {};
}

export default async function Page({ params }: PageProps<"/workspace/[section]">) {
  const { section } = await params;
  if (!isSection(section)) notFound();
  if (section === "wire") return <Suspense fallback={<p>Loading packets…</p>}><WireInspector /></Suspense>;
  const Component = sections[section].component;
  return section === "activity" ? <Workbench activity /> : <Component />;
}
