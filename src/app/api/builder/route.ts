import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { appendWorkerLog } from "@/lib/store";
import {
  generateWebsiteWithAI,
  getBuilderKeyStatus,
  listBuilderProjects,
  pushGeneratedProjectToGitHub,
  resolveBuilderSecret,
  saveBuilderProject,
  saveEncryptedBuilderSecrets,
} from "@/lib/websiteBuilder";
import { AIBuilderProvider } from "@/types/system";

export const dynamic = "force-dynamic";

function isOwner(req: NextRequest): boolean {
  return verifySessionTokenValue(req.cookies.get(OWNER_COOKIE_NAME)?.value);
}

export async function GET(req: NextRequest) {
  if (!isOwner(req)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  const [keyStatus, projects] = await Promise.all([
    getBuilderKeyStatus(),
    listBuilderProjects(),
  ]);

  return NextResponse.json({
    ok: true,
    keyStatus,
    projects,
  });
}

export async function POST(req: NextRequest) {
  if (!isOwner(req)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      action?: "SAVE_KEYS" | "GENERATE_AND_PUSH";
      prompt?: string;
      repoName?: string;
      isPrivateRepo?: boolean;
      pushToGithub?: boolean;
      provider?: AIBuilderProvider;
      model?: string;
      geminiApiKey?: string;
      openaiApiKey?: string;
      githubToken?: string;
      saveKeysInVault?: boolean;
    };

    // Action 1: Save encrypted API keys / GitHub PAT into server-only AES-256-GCM Vault
    if (body.action === "SAVE_KEYS") {
      await saveEncryptedBuilderSecrets({
        geminiKey: body.geminiApiKey,
        openaiKey: body.openaiApiKey,
        githubToken: body.githubToken,
      });
      await appendWorkerLog(
        "SECURITY",
        "INFO",
        "Owner updated AES-256-GCM encrypted AI Website Builder API keys in Server Vault."
      );
      const keyStatus = await getBuilderKeyStatus();
      return NextResponse.json({ ok: true, keyStatus });
    }

    // Action 2: Full Autonomous AI Website Generation + Optional GitHub Repo Push + 1-Click Vercel Link
    const prompt = (body.prompt || "").trim();
    if (!prompt) {
      return NextResponse.json(
        { error: "Please enter a website or app prompt to build." },
        { status: 400 }
      );
    }

    const provider: AIBuilderProvider =
      body.provider === "openai"
        ? "openai"
        : body.provider === "gemini"
        ? "gemini"
        : "free_builtin";
    const shouldSave = body.saveKeysInVault !== false;

    if (shouldSave && (body.geminiApiKey || body.openaiApiKey || body.githubToken)) {
      await saveEncryptedBuilderSecrets({
        geminiKey: body.geminiApiKey,
        openaiKey: body.openaiApiKey,
        githubToken: body.githubToken,
      });
    }

    const aiApiKey =
      provider === "gemini"
        ? await resolveBuilderSecret("GEMINI_API_KEY", body.geminiApiKey)
        : provider === "openai"
        ? await resolveBuilderSecret("OPENAI_API_KEY", body.openaiApiKey)
        : "";

    const effectiveProvider: AIBuilderProvider =
      provider === "free_builtin" || !aiApiKey ? "free_builtin" : provider;

    const shouldPushGithub = Boolean(body.pushToGithub);
    const githubToken = shouldPushGithub
      ? await resolveBuilderSecret("GITHUB_PAT", body.githubToken)
      : "";

    // 1. Generate full Next.js repository + standalone live preview (100% Free Built-In or Gemini/OpenAI)
    const { modelUsed, output } = await generateWebsiteWithAI({
      prompt,
      provider: effectiveProvider,
      model: body.model,
      apiKey: aiApiKey,
    });

    const desiredRepoName = (body.repoName || "").trim() || output.projectSlug;
    const isPrivateRepo = Boolean(body.isPrivateRepo);

    let repoFullName: string | null = null;
    let repoUrl: string | null = null;
    let vercelDeployUrl: string | null = null;

    // 2. Automatically create new GitHub repository & push all generated files
    if (shouldPushGithub && githubToken) {
      const ghResult = await pushGeneratedProjectToGitHub({
        githubToken,
        repoName: desiredRepoName,
        description: `Built by Private Personal Master AI Worker: ${prompt.slice(0, 100)}`,
        isPrivate: isPrivateRepo,
        files: output.files,
      });
      repoFullName = ghResult.repoFullName;
      repoUrl = ghResult.repoUrl;
      vercelDeployUrl = ghResult.vercelDeployUrl;
    }

    // 3. Persist project build record in Supabase / Server Vault
    const project = await saveBuilderProject({
      name: desiredRepoName,
      prompt,
      provider,
      model: modelUsed,
      files: output.files,
      previewHtml: output.previewHtml,
      repoFullName,
      repoUrl,
      vercelDeployUrl,
      isPrivateRepo,
    });

    const keyStatus = await getBuilderKeyStatus();

    return NextResponse.json({
      ok: true,
      project,
      keyStatus,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unexpected AI Website Builder error.";
    await appendWorkerLog("WEB_BUILDER", "WARN", `AI Builder error: ${msg}`);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
