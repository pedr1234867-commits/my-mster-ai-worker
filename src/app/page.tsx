import { isOwnerAuthenticatedServer, isUsingDefaultDevCredentials } from "@/lib/security";
import VaultShell from "@/components/VaultShell";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const unlocked = isOwnerAuthenticatedServer();
  const showPreviewHint = isUsingDefaultDevCredentials();

  return <VaultShell initialUnlocked={unlocked} showPreviewHint={showPreviewHint} />;
}
