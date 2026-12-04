import { LandingBento } from "./_components/landing/bento";
import { LandingClosing, LandingFooter } from "./_components/landing/closing";
import { LandingHero } from "./_components/landing/hero";
import { LandingMotion } from "./_components/landing/motion";
import { SpatialExchange } from "./_components/landing/spatial";
import "./_components/landing/landing.css";

export default function Home() {
  return (
    <LandingMotion>
      <main className="landing" id="top">
        <LandingHero />
        <SpatialExchange />
        <LandingBento />
        <LandingClosing />
        <LandingFooter />
      </main>
    </LandingMotion>
  );
}
