"use client";

import { QueryProvider } from "@/components/providers/query-provider";
import { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  return <QueryProvider>{children}</QueryProvider>;
}
