"use client";

import React, { Component, ErrorInfo, ReactNode, useState } from "react";
import OwnerLockGate from "@/components/OwnerLockGate";
import CommandCenterDashboard from "@/components/CommandCenterDashboard";

interface VaultShellProps {
  initialUnlocked: boolean;
  showPreviewHint: boolean;
}

class TerminalErrorBoundary extends Component<
  { children: ReactNode; onLock: () => void },
  { error: Error | null }
> {
  constructor(props: { children: ReactNode; onLock: () => void }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("CommandCenterDashboard render error:", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#04060B] text-slate-100 flex items-center justify-center px-4">
          <div className="max-w-md w-full rounded-2xl border border-rose-500/40 bg-[#0B0F17] p-6 space-y-4">
            <h2 className="text-base font-bold text-rose-300">
              Terminal Render Recovery Triggered
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              {this.state.error.message || "Unexpected client rendering error."}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs"
              >
                Reload Terminal
              </button>
              <button
                type="button"
                onClick={() => {
                  this.setState({ error: null });
                  this.props.onLock();
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 font-semibold text-xs border border-slate-700"
              >
                Return to Owner Gate
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function VaultShell({ initialUnlocked, showPreviewHint }: VaultShellProps) {
  const [unlocked, setUnlocked] = useState(initialUnlocked);

  if (!unlocked) {
    if (typeof OwnerLockGate !== "function") {
      return null;
    }
    return (
      <OwnerLockGate
        showPreviewHint={showPreviewHint}
        onUnlocked={() => setUnlocked(true)}
      />
    );
  }

  if (typeof CommandCenterDashboard !== "function") {
    return (
      <div className="min-h-screen bg-[#04060B] text-slate-100 flex items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-amber-500/40 bg-[#0B0F17] p-6 space-y-3 text-center">
          <p className="text-sm font-bold text-amber-300">
            Dashboard bundle update detected
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs"
          >
            Refresh Workstation
          </button>
        </div>
      </div>
    );
  }

  return (
    <TerminalErrorBoundary onLock={() => setUnlocked(false)}>
      <CommandCenterDashboard onLockedOut={() => setUnlocked(false)} />
    </TerminalErrorBoundary>
  );
}
