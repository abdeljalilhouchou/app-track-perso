"use client";

import { createContext, useContext } from "react";
import type { CoreModule } from "@/lib/modules";

const ModulesContext = createContext<readonly CoreModule[]>([]);

/** The modules the person turned off, for every link and tile that leads to one. */
export function ModulesProvider({ off, children }: { off: readonly CoreModule[]; children: React.ReactNode }) {
  return <ModulesContext.Provider value={off}>{children}</ModulesContext.Provider>;
}

export function useModulesOff() {
  return useContext(ModulesContext);
}
