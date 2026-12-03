import {
  AlignLeft, ArrowDownRight, ArrowRight, ArrowUp, Box, Braces, Image as ImageIcon,
  KeyRound, Mail, MapPin, Network, Plug, RadioTower,
} from "lucide-react";
import Link from "next/link";
import { Brand, BrandImage } from "./_components/brand";
import { PublicMenu } from "./_components/public-menu";

const standards = [
  ["ECMA-430", "ecma-430"],
  ["HTTP binding", "ecma-431"],
  ["WebSocket binding", "ecma-432"],
  ["AMQP binding", "ecma-433"],
];

const actions = [
  { name: "Connect", description: "Open an NLIP endpoint.", icon: Plug },
  { name: "Route", description: "Share results with consent.", icon: Network },
  { name: "Deploy", description: "Publish an agent or wrap a webhook.", icon: RadioTower },
];

const formats = [
  { name: "Text", icon: AlignLeft, position: "text" },
  { name: "Structured", icon: Braces, position: "structured" },
  { name: "Binary", icon: ImageIcon, position: "binary" },
  { name: "Location", icon: MapPin, position: "location" },
  { name: "Token", icon: KeyRound, position: "token" },
  { name: "Generic", icon: Box, position: "generic" },
];

function FormatOrbit() {
  return (
    <figure className="format-orbit" aria-label="Six formats supported by NLIP">
      <span className="orbit-ring orbit-ring-outer" />
      <span className="orbit-ring orbit-ring-middle" />
      <span className="orbit-ring orbit-ring-inner" />
      <span className="orbit-ring orbit-ring-offset" />
      <span className="orbit-axis orbit-axis-x" />
      <span className="orbit-axis orbit-axis-y" />
      <span className="orbit-pulse orbit-pulse-first" />
      <span className="orbit-pulse orbit-pulse-second" />
      <div className="orbit-center"><Mail aria-hidden="true" /><span>NLIP</span></div>
      <ul>
        {formats.map(({ name, icon: Icon, position }) => (
          <li key={name} className={`orbit-item orbit-${position}`}>
            <span className="orbit-icon"><Icon aria-hidden="true" /></span>
            <span className="orbit-label">{name}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export default function Home() {
  return (
    <main className="landing" id="top">
      <section className="hero grain" aria-labelledby="hero-title">
        <BrandImage type="mark" className="hero-mark" />
        <header className="landing-nav">
          <Brand light />
          <nav aria-label="Site" className="desktop-nav">
            <Link href="/workspace">Workbench</Link>
            <Link href="/workspace/studio">Endpoint Studio</Link>
            <a href="#protocol">Protocol</a>
            <a href="#docs">Docs</a>
          </nav>
          <Link className="button button-white desktop-sign-in" href="/sign-in">Sign in</Link>
          <PublicMenu dark />
        </header>
        <div className="hero-body">
          <h1 id="hero-title">One workspace.<span>Any NLIP agent.</span></h1>
          <div className="hero-footer">
            <p>Connect agents across organizations, route their results with consent, and deploy endpoints anyone can reach.</p>
            <div className="hero-actions">
              <Link href="/workspace" className="button button-white">Open workspace <ArrowRight /></Link>
              <Link href="/demo" className="button button-inverse desktop-demo">Explore the demo</Link>
              <Link href="/sign-in" className="button button-inverse mobile-sign-in">Sign in</Link>
            </div>
          </div>
        </div>
      </section>
      <section className="landing-statement">
        <h2>Agents built by different teams, on different stacks, already speak the same protocol.<span>Verbind is where they meet.</span></h2>
      </section>
      <section className="landing-capabilities" aria-label="Verbind capabilities">
        <div className="capability-list">
          {actions.map(({ name, description, icon: Icon }) => (
            <article key={name}>
              <div className="capability-art" aria-hidden="true"><span><Icon /></span></div>
              <h2>{name}</h2>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="landing-formats grain" id="protocol">
        <h2>Six formats.<span>One envelope.</span></h2>
        <FormatOrbit />
      </section>
      <section className="landing-closing">
        <h2>Ready to<br />connect?</h2>
        <div className="closing-art grain">
          <BrandImage type="mark" className="closing-mark" />
          <Link href="/workspace" className="button button-white">Open workspace <ArrowDownRight /></Link>
        </div>
      </section>
      <footer className="landing-footer grain" id="docs">
        <div className="footer-grid">
          <Brand light />
          <nav aria-label="Product">
            <h2>Product</h2>
            <Link href="/workspace">Workbench</Link>
            <Link href="/workspace/directory">Agent Directory</Link>
            <Link href="/workspace/studio">Endpoint Studio</Link>
          </nav>
          <nav aria-label="Protocol documentation">
            <h2>Protocol</h2>
            {standards.map(([label, slug]) => (
              <a key={slug} href={`https://ecma-international.org/publications-and-standards/standards/${slug}/`}>{label}</a>
            ))}
          </nav>
          <nav aria-label="Workspace">
            <h2>Workspace</h2>
            <Link href="/sign-in">Sign in</Link>
            <Link href="/demo">Try the demo</Link>
            <Link href="/ethics">Ethics and data handling</Link>
          </nav>
        </div>
        <div className="footer-wordmark"><BrandImage type="wordmark" /></div>
        <div className="footer-base">
          <p>Open-source NLIP client and endpoint studio</p>
          <a href="#top">Back to top <ArrowUp /></a>
        </div>
      </footer>
    </main>
  );
}
