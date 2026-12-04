"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

export const LANDING_EASE = [0.22, 1, 0.36, 1] as const;
export const LANDING_SPRING = { type: "spring", stiffness: 360, damping: 28, mass: 0.8 } as const;
export const VIEWPORT_ONCE = { once: true, amount: 0.28 } as const;

export function LandingMotion({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
