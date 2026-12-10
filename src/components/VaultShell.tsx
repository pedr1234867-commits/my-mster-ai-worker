"use client";

import React, { useState } from "react";
import OwnerLockGate from "@/components/OwnerLockGate";
import CommandCenterDashboard from "@/components/CommandCenterDashboard";

interface VaultShellProps {
  initialUnlocked: boolean;
  showPreviewHint: boolean;
}

export default function VaultShell({ initialUnlocked, showPreviewHint }: VaultShellProps) {
  const [unlocked, setUnlocked] = useState(initialUnlocked);

  if (!unlocked) {
    return (
      <OwnerLockGate
        showPreviewHint={showPreviewHint}
        onUnlocked={() => setUnlocked(true)}
      />
    );
  }

  return <CommandCenterDashboard onLockedOut={() => setUnlocked(false)} />;
}
