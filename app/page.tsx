import { LandingClosing, LandingFooter, LandingStatement } from "./_components/landing/closing";
import { LandingFormats } from "./_components/landing/formats";
import { LandingHero } from "./_components/landing/hero";
import { SpatialExchange } from "./_components/landing/spatial";
import "./_components/landing/landing.css";

export default function Home() {
  return <main className="landing" id="top">
    <LandingHero />
    <LandingStatement />
    <SpatialExchange />
    <LandingFormats />
    <LandingClosing />
    <LandingFooter />
  </main>;
}
