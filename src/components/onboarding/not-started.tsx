"use client";

import type { ReactNode } from "react";
import { useGuide } from "./provider";

/** Removes its content the moment the programme is started, without waiting for a page load. */
export function NotStarted({ children }: { children: ReactNode }) {
  return useGuide().p.started ? null : children;
}
