import { NextRequest, NextResponse } from "next/server";
import { OWNER_COOKIE_NAME, verifySessionTokenValue } from "@/lib/security";
import {
  executeAutonomousMasterAgent,
  listAgentSessions,
  MASTER_WORKER_REPO,
} from "@/lib/autonomousAgent";
import {
  getBuilderKeyStatus,
  listBuilderProjects,
  saveEncryptedBuilderSecrets,
} from "@/lib/websiteBuilder";
import { AIBuilderProvider } from "@/types/system";
import { validateAndDescribeAttachments } from "@/lib/agentAttachments";

export const dynamic = "force-dynamic";

function isOwner(req: NextRequest): boolean {
  return verifySessionTokenValue(req.cookies.get(OWNER_COOKIE_NAME)?.value);
}

export async function GET(req: NextRequest) {
  if (!isOwner(req)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  const [sessions, projects, keyStatus] = await Promise.all([
    listAgentSessions(),
    listBuilderProjects(),
    getBuilderKeyStatus(),
  ]);

  return NextResponse.json({
    ok: true,
    masterRepo: MASTER_WORKER_REPO,
    sessions,
    projects,
    keyStatus,
  });
}

export async function POST(req: NextRequest) {
  if (!isOwner(req)) {
    return NextResponse.json({ error: "OWNER_LOCKED" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      sessionId?: string;
      prompt?: string;
      selfUpgradeWorker?: boolean;
      autoPushGithub?: boolean;
      isPrivateRepo?: boolean;
      repoName?: string;
      provider?: AIBuilderProvider;
      geminiApiKey?: string;
      openaiApiKey?: string;
      githubToken?: string;
      attachments?: unknown[];
    };

    const prompt = (body.prompt || "").trim();
    const uploaded = validateAndDescribeAttachments(body.attachments);
    const promptWithFiles = uploaded.context
      ? `${prompt}\n\n[Attached file contents and context]\n${uploaded.context}`
      : prompt;
    if (!prompt && uploaded.attachments.length === 0) {
      return NextResponse.json(
        { error: "Enter a task or instruction for your Autonomous Master Agent." },
        { status: 400 }
      );
    }

    if (body.geminiApiKey || body.openaiApiKey || body.githubToken) {
      await saveEncryptedBuilderSecrets({
        geminiKey: body.geminiApiKey,
        openaiKey: body.openaiApiKey,
        githubToken: body.githubToken,
      });
    }

    const result = await executeAutonomousMasterAgent({
      sessionId: body.sessionId,
      prompt: promptWithFiles || "Please inspect the attached file(s) and explain what they contain.",
      attachments: uploaded.images,
      selfUpgradeWorker: Boolean(body.selfUpgradeWorker),
      autoPushGithub: body.autoPushGithub !== false,
      isPrivateRepo: Boolean(body.isPrivateRepo),
      repoName: body.repoName,
      provider: body.provider || "free_builtin",
      geminiApiKey: body.geminiApiKey,
      openaiApiKey: body.openaiApiKey,
      githubToken: body.githubToken,
    });

    const [sessions, projects, keyStatus] = await Promise.all([
      listAgentSessions(),
      listBuilderProjects(),
      getBuilderKeyStatus(),
    ]);

    return NextResponse.json({
      ok: true,
      ...result,
      sessions,
      projects,
      keyStatus,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Autonomous Master Agent execution error.";
    const uploadInputError = /Attach up to|Unsupported file type|Combined upload size|invalid file data|could not be read/i.test(msg);
    return NextResponse.json({ error: msg }, { status: uploadInputError ? 400 : 500 });
  }
}
