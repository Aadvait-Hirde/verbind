import type { Metadata } from "next";
import { Brand } from "../_components/brand";

export const metadata: Metadata = { title: "Ethics and data handling" };

export default function Ethics() {
  return <main className="ethics-page">
    <Brand />
    <h1>Ethics and data handling</h1>
    <p>Verbind gives people review and control over data sent between agents. A route can suggest a transfer. The person using the workspace decides whether to send it.</p>
    <h2>Consent and identity</h2>
    <p>A transfer identifies the receiving endpoint and the selected data. Users can deny a proposal, approve it once, or grant limited permission for a session. The audit records the decision and delivery outcome.</p>
    <h2>Agent results</h2>
    <p>Responses may be incomplete, wrong, or misleading. The workbench identifies the source and exposes its protocol record. The travel demo uses fictional providers and synthetic records.</p>
    <h2>Credentials and retention</h2>
    <p>Endpoint credentials are scoped to their destination and kept out of trace exports. Account workspaces are private. Guest demo workspaces expire after two hours.</p>
  </main>;
}
