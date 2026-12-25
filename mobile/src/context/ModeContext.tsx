import React, { createContext, useContext, useMemo, useState } from "react";
import type { AppMode, TabKey } from "../types/api";

interface ModeContextValue {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  activeTab: TabKey;
  setActiveTab: (tab: TabKey) => void;
}

const ModeContext = createContext<ModeContextValue | null>(null);

export function ModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<AppMode>("health");
  const [activeTab, setActiveTab] = useState<TabKey>("dashboard");

  const value = useMemo<ModeContextValue>(
    () => ({
      mode,
      setMode,
      activeTab,
      setActiveTab,
    }),
    [mode, activeTab],
  );

  return <ModeContext.Provider value={value}>{children}</ModeContext.Provider>;
}

export function useMode(): ModeContextValue {
  const ctx = useContext(ModeContext);
  if (!ctx) {
    throw new Error("useMode must be used inside ModeProvider");
  }
  return ctx;
}
