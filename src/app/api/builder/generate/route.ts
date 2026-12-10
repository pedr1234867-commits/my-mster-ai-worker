import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import { appendWorkerLog } from "@/lib/store";
import { runUniversalTaskAssistant } from "@/lib/freeAiEngine";
import {
  generateWebsiteWithAI,
  getBuilderKeyStatus,
  pushGeneratedProjectToGitHub,
  resolveBuilderSecret,
  saveBuilderProject,
  saveEncryptedBuilderSecrets,
} from "@/lib/websiteBuilder";
import { AIBuilderProvider, AssistantResponseRecord, StudioMode } from "@/types/system";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!verifySessionTokenValue(token)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      mode?: StudioMode;
      prompt?: string;
      taskCategory?: AssistantResponseRecord["category"];
      provider?: AIBuilderProvider;
      model?: string;
      repoName?: string;
      pushToGithub?: boolean;
      isPrivateRepo?: boolean;
      geminiApiKey?: string;
      openaiApiKey?: string;
      githubToken?: string;
      saveKeysInVault?: boolean;
    };

    const prompt = (body.prompt || "").trim();
    if (!prompt) {
      return NextResponse.json({ error: "Please enter a prompt or task." }, { status: 400 });
    }

    if (body.saveKeysInVault !== false && (body.geminiApiKey || body.openaiApiKey || body.githubToken)) {
      await saveEncryptedBuilderSecrets({
        geminiKey: body.geminiApiKey,
        openaiKey: body.openaiApiKey,
        githubToken: body.githubToken,
      });
    }

    const geminiKey = await resolveBuilderSecret("GEMINI_API_KEY", body.geminiApiKey);
    const openaiKey = await resolveBuilderSecret("OPENAI_API_KEY", body.openaiApiKey);

    // ------------------------------------------------------------------------
    // MODE B: Universal AI Task Assistant (Scripts, Business/Ecom, Workflows)
    // ------------------------------------------------------------------------
    if (body.mode === "TASK_ASSISTANT") {
      const assistantResult = await runUniversalTaskAssistant({
        prompt,
        category: body.taskCategory || "SCRIPT",
        geminiKey: body.provider === "gemini" || (!body.provider && geminiKey) ? geminiKey : undefined,
        openaiKey: body.provider === "openai" ? openaiKey : undefined,
      });

      await appendWorkerLog(
        "WEB_BUILDER",
        "INFO",
        `Universal AI Task Assistant completed [${assistantResult.category}] via ${assistantResult.providerUsed}.`
      );

      const keyStatus = await getBuilderKeyStatus();
      return NextResponse.json({
        ok: true,
        mode: "TASK_ASSISTANT",
        assistantResult,
        keyStatus,
      });
    }

    // ------------------------------------------------------------------------
    // MODE A: 100% Free Website/App Builder + Live Preview + Optional GitHub/Vercel
    // ------------------------------------------------------------------------
    const requestedProvider: AIBuilderProvider = body.provider || "free_builtin";
    const selectedKey =
      requestedProvider === "gemini"
        ? geminiKey
        : requestedProvider === "openai"
        ? openaiKey
        : "";

    // Even if user selected Gemini/OpenAI without setting a key yet, gracefully run Free Built-In Engine!
    const effectiveProvider: AIBuilderProvider =
      requestedProvider === "free_builtin" || !selectedKey ? "free_builtin" : requestedProvider;

    const { modelUsed, output } = await generateWebsiteWithAI({
      prompt,
      provider: effectiveProvider,
      model: body.model,
      apiKey: selectedKey,
    });

    const desiredRepoName = (body.repoName || "").trim() || output.projectSlug;
    const isPrivateRepo = Boolean(body.isPrivateRepo);
    const githubToken = await resolveBuilderSecret("GITHUB_PAT", body.githubToken);

    let repoFullName: string | null = null;
    let repoUrl: string | null = null;
    let vercelDeployUrl: string | null = null;
    let githubNotice: string | null = null;

    if (body.pushToGithub && githubToken) {
      const ghResult = await pushGeneratedProjectToGitHub({
        githubToken,
        repoName: desiredRepoName,
        description: `Built by Personal Master AI Studio: ${prompt.slice(0, 100)}`,
        isPrivate: isPrivateRepo,
        files: output.files,
      });
      repoFullName = ghResult.repoFullName;
      repoUrl = ghResult.repoUrl;
      vercelDeployUrl = ghResult.vercelDeployUrl;
    } else if (body.pushToGithub && !githubToken) {
      githubNotice =
        "Generated 100% free with Live Preview! (Add a GitHub Token in the Encrypted Key Vault anytime you want 1-click GitHub Repo push & Vercel deploy).";
    }

    const project = await saveBuilderProject({
      name: desiredRepoName,
      prompt,
      provider: effectiveProvider,
      model: modelUsed,
      files: output.files,
      previewHtml: output.previewHtml,
      repoFullName,
      repoUrl,
      vercelDeployUrl,
      isPrivateRepo,
    });

    await appendWorkerLog(
      "WEB_BUILDER",
      "INFO",
      `Built full-stack web app "${desiredRepoName}" (${output.files.length} files) using ${modelUsed}.`
    );

    const keyStatus = await getBuilderKeyStatus();
    return NextResponse.json({
      ok: true,
      mode: "WEBSITE_BUILDER",
      project,
      githubNotice,
      keyStatus,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unexpected AI Studio generation error.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
