import "server-only";
import crypto from "crypto";
import { decryptServerSecret, encryptServerSecret } from "@/lib/security";
import { appendWorkerLog, getServerSupabase } from "@/lib/store";
import {
  AIBuilderProvider,
  BuilderProjectRecord,
  GeneratedFileItem,
  AgentAttachment,
  SavedBuilderKeyStatus,
} from "@/types/system";
import { generateFreeZeroKeyWebsite } from "@/lib/freeAiEngine";

type SecretKeyName = "GEMINI_API_KEY" | "OPENAI_API_KEY" | "GITHUB_PAT";

interface BuilderMemoryState {
  encryptedSecrets: Partial<Record<SecretKeyName, string>>;
  projects: BuilderProjectRecord[];
}

declare global {
  // eslint-disable-next-line no-var
  var __EXNESS_AI_BUILDER_VAULT__: BuilderMemoryState | undefined;
}

function getBuilderMemory(): BuilderMemoryState {
  if (!globalThis.__EXNESS_AI_BUILDER_VAULT__) {
    globalThis.__EXNESS_AI_BUILDER_VAULT__ = {
      encryptedSecrets: {},
      projects: [],
    };
  }
  return globalThis.__EXNESS_AI_BUILDER_VAULT__;
}

// ============================================================================
// Encrypted Server-Side API Key & GitHub Token Vault
// ============================================================================
export async function saveEncryptedBuilderSecrets(input: {
  geminiKey?: string;
  openaiKey?: string;
  githubToken?: string;
}): Promise<void> {
  const entries: Array<[SecretKeyName, string | undefined]> = [
    ["GEMINI_API_KEY", input.geminiKey?.trim()],
    ["OPENAI_API_KEY", input.openaiKey?.trim()],
    ["GITHUB_PAT", input.githubToken?.trim()],
  ];

  const sb = getServerSupabase();
  const mem = getBuilderMemory();

  for (const [name, rawVal] of entries) {
    if (!rawVal) continue;
    const encrypted = encryptServerSecret(rawVal);
    mem.encryptedSecrets[name] = encrypted;

    if (sb) {
      await sb.from("owner_secrets_vault").upsert(
        {
          secret_name: name,
          encrypted_value: encrypted,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "secret_name" }
      );
    }
  }
}

export async function resolveBuilderSecret(
  name: SecretKeyName,
  requestOverride?: string
): Promise<string> {
  if (requestOverride && requestOverride.trim()) {
    return requestOverride.trim();
  }

  // 1. Check Supabase owner_secrets_vault
  const sb = getServerSupabase();
  if (sb) {
    const { data } = await sb
      .from("owner_secrets_vault")
      .select("encrypted_value")
      .eq("secret_name", name)
      .maybeSingle();
    if (data?.encrypted_value) {
      try {
        return decryptServerSecret(data.encrypted_value);
      } catch {
        // Fallback below
      }
    }
  }

  // 2. Check Server Encrypted Memory Vault
  const mem = getBuilderMemory();
  const memEnc = mem.encryptedSecrets[name];
  if (memEnc) {
    try {
      return decryptServerSecret(memEnc);
    } catch {
      // Fallback below
    }
  }

  // 3. Check Server Environment Variables
  if (name === "GEMINI_API_KEY") return (process.env.GEMINI_API_KEY || "").trim();
  if (name === "OPENAI_API_KEY") return (process.env.OPENAI_API_KEY || "").trim();
  if (name === "GITHUB_PAT") return (process.env.GITHUB_BUILDER_TOKEN || "").trim();
  return "";
}

export async function getBuilderKeyStatus(): Promise<SavedBuilderKeyStatus> {
  const [gem, oai, gh] = await Promise.all([
    resolveBuilderSecret("GEMINI_API_KEY"),
    resolveBuilderSecret("OPENAI_API_KEY"),
    resolveBuilderSecret("GITHUB_PAT"),
  ]);

  return {
    hasGeminiKey: Boolean(gem),
    hasOpenaiKey: Boolean(oai),
    hasGithubToken: Boolean(gh),
    githubDefaultOwner: null,
  };
}

export async function listBuilderProjects(): Promise<BuilderProjectRecord[]> {
  const sb = getServerSupabase();
  if (sb) {
    const { data, error } = await sb
      .from("builder_projects")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20);
    if (!error && data) {
      return data.map((row: Record<string, unknown>) => ({
        id: String(row.id),
        name: String(row.name),
        prompt: String(row.prompt),
        provider: (row.provider as AIBuilderProvider) || "gemini",
        model: String(row.model),
        files: (row.files as GeneratedFileItem[]) || [],
        previewHtml: String(row.preview_html || ""),
        repoFullName: (row.repo_full_name as string) || null,
        repoUrl: (row.repo_url as string) || null,
        vercelDeployUrl: (row.vercel_deploy_url as string) || null,
        isPrivateRepo: Boolean(row.is_private_repo),
        createdAt: String(row.created_at),
      }));
    }
  }
  return [...getBuilderMemory().projects];
}

export async function saveBuilderProject(
  record: Omit<BuilderProjectRecord, "id" | "createdAt">
): Promise<BuilderProjectRecord> {
  const nowIso = new Date().toISOString();
  const sb = getServerSupabase();

  if (sb) {
    const { data, error } = await sb
      .from("builder_projects")
      .insert({
        name: record.name,
        prompt: record.prompt,
        provider: record.provider,
        model: record.model,
        files: record.files,
        preview_html: record.previewHtml,
        repo_full_name: record.repoFullName,
        repo_url: record.repoUrl,
        vercel_deploy_url: record.vercelDeployUrl,
        is_private_repo: record.isPrivateRepo,
      })
      .select("*")
      .single();

    if (!error && data) {
      return {
        ...record,
        id: String(data.id),
        createdAt: String(data.created_at || nowIso),
      };
    }
  }

  const full: BuilderProjectRecord = {
    ...record,
    id: crypto.randomUUID(),
    createdAt: nowIso,
  };
  const mem = getBuilderMemory();
  mem.projects = [full, ...mem.projects].slice(0, 25);
  return full;
}

// ============================================================================
// AI Full-Stack Next.js + Live Preview Code Generator (Gemini & OpenAI)
// ============================================================================
const SYSTEM_ARCHITECT_PROMPT = `You are an elite Principal Product Designer and Full-Stack Next.js 14 + Tailwind CSS Engineer.
Given a user's app or website prompt, generate a complete, modern, visually striking, responsive Next.js 14 App Router + Tailwind CSS repository AND a self-contained interactive HTML preview.

Return STRICT JSON ONLY (no markdown fences outside JSON) matching this exact schema:
{
  "projectSlug": "kebab-case-repo-name",
  "files": [
    { "path": "package.json", "content": "..." },
    { "path": "tsconfig.json", "content": "..." },
    { "path": "next.config.mjs", "content": "..." },
    { "path": "postcss.config.js", "content": "..." },
    { "path": "tailwind.config.ts", "content": "..." },
    { "path": "src/app/globals.css", "content": "..." },
    { "path": "src/app/layout.tsx", "content": "..." },
    { "path": "src/app/page.tsx", "content": "..." },
    { "path": "README.md", "content": "..." }
  ],
  "previewHtml": "<!DOCTYPE html><html lang='en'>...complete standalone responsive HTML+CSS+JS preview with inline styles/interactive JS so it renders richly with zero external network dependencies...</html>"
}

CRITICAL RULES FOR GENERATED NEXT.JS CODE:
1. Must build cleanly on Vercel out-of-the-box with zero missing imports (only depend on next 14.2.18, react 18.3.1, react-dom 18.3.1, lucide-react, tailwindcss, postcss, autoprefixer, typescript, @types/node, @types/react, @types/react-dom).
2. Include interactive client state ("use client" in src/app/page.tsx or components) such as working carts, filters, modals, tabs, calculators, or forms tailored to the user's prompt.
3. Make "previewHtml" a complete, polished standalone HTML5 document with rich embedded CSS and vanilla JS interactivity mirroring the app design so the instant live preview iframe works offline/sandboxed.`;

interface ParsedAIBuildOutput {
  projectSlug: string;
  files: GeneratedFileItem[];
  previewHtml: string;
}

function extractJsonObject(raw: string): ParsedAIBuildOutput {
  const trimmed = raw.trim();
  const cleaned = trimmed
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error("AI model response did not contain valid JSON project output.");
  }

  const parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as Partial<ParsedAIBuildOutput>;
  if (!Array.isArray(parsed.files) || parsed.files.length === 0) {
    throw new Error("AI response JSON was missing generated project files.");
  }

  return {
    projectSlug:
      (parsed.projectSlug || "ai-generated-web-app")
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-+|-+$/g, "") || "ai-generated-web-app",
    files: parsed.files.map((f) => ({
      path: String(f.path).replace(/^\/+/, ""),
      content: String(f.content),
    })),
    previewHtml: String(parsed.previewHtml || "<html><body><h1>Generated App Ready</h1></body></html>"),
  };
}

export async function generateWebsiteWithAI(params: {
  prompt: string;
  provider: AIBuilderProvider;
  model?: string;
  apiKey?: string;
  attachments?: AgentAttachment[];
}): Promise<{ modelUsed: string; output: ParsedAIBuildOutput }> {
  const { prompt, provider, apiKey, attachments = [] } = params;

  // 100% Free Built-In Zero-Key Mode (or automatic fallback if no API key provided)
  if (provider === "free_builtin" || !apiKey?.trim()) {
    return generateFreeZeroKeyWebsite(SYSTEM_ARCHITECT_PROMPT, prompt);
  }

  if (provider === "gemini") {
    const model = params.model?.trim() || "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_ARCHITECT_PROMPT }],
        },
        contents: [
          {
            role: "user",
            parts: [
              { text: `Build this complete website/application. Use the attached image(s) as visual references if provided.\n\n${prompt}` },
              ...attachments.filter((a) => a.mimeType.startsWith("image/") && a.dataBase64).map((a) => ({ inline_data: { mime_type: a.mimeType, data: a.dataBase64 as string } })),
            ],
          },
        ],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(110_000),
    });

    if (!res.ok) {
      const errTxt = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${errTxt.slice(0, 260)}`);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    return { modelUsed: model, output: extractJsonObject(rawText) };
  }

  // OpenAI Chat Completions JSON Mode
  const model = params.model?.trim() || "gpt-4o-mini";
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_ARCHITECT_PROMPT },
        { role: "user", content: `Build this complete website/application:\n\n${prompt}` },
      ],
    }),
    signal: AbortSignal.timeout(110_000),
  });

  if (!res.ok) {
    const errTxt = await res.text();
    throw new Error(`OpenAI API error (${res.status}): ${errTxt.slice(0, 260)}`);
  }

  const data = await res.json();
  const rawText = data?.choices?.[0]?.message?.content || "";
  return { modelUsed: model, output: extractJsonObject(rawText) };
}

// ============================================================================
// GitHub REST API: Create Repo + Atomic Multi-File Git Tree Commit + Vercel Link
// ============================================================================
async function ghRequest<T>(
  token: string,
  path: string,
  init: RequestInit = {}
): Promise<{ status: number; data: T }> {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    signal: AbortSignal.timeout(30_000),
  });

  const text = await res.text();
  let parsed: unknown = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text };
  }

  if (!res.ok) {
    const msg =
      typeof parsed === "object" && parsed !== null && "message" in parsed
        ? String((parsed as { message: unknown }).message)
        : text.slice(0, 200);
    throw new Error(`GitHub API ${res.status} on ${path}: ${msg}`);
  }

  return { status: res.status, data: parsed as T };
}

export async function pushGeneratedProjectToGitHub(params: {
  githubToken: string;
  repoName: string;
  description: string;
  isPrivate: boolean;
  files: GeneratedFileItem[];
}): Promise<{
  owner: string;
  repoFullName: string;
  repoUrl: string;
  vercelDeployUrl: string;
}> {
  const cleanRepoName =
    params.repoName
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "") || `ai-app-${Date.now().toString().slice(-5)}`;

  // 1. Identify authenticated GitHub Owner
  const { data: user } = await ghRequest<{ login: string }>(params.githubToken, "/user");
  const owner = user.login;

  // 2. Create repository with auto_init: true so main branch & initial commit exist immediately
  let finalRepoName = cleanRepoName;
  try {
    await ghRequest(params.githubToken, "/user/repos", {
      method: "POST",
      body: JSON.stringify({
        name: finalRepoName,
        description: params.description.slice(0, 140),
        private: params.isPrivate,
        auto_init: true,
      }),
    });
  } catch (err) {
    // If repo name already exists, append short timestamp suffix so creation never collides
    if (err instanceof Error && err.message.includes("422")) {
      finalRepoName = `${cleanRepoName}-${Math.floor(Date.now() / 1000)
        .toString()
        .slice(-4)}`;
      await ghRequest(params.githubToken, "/user/repos", {
        method: "POST",
        body: JSON.stringify({
          name: finalRepoName,
          description: params.description.slice(0, 140),
          private: params.isPrivate,
          auto_init: true,
        }),
      });
    } else {
      throw err;
    }
  }

  const repoFullName = `${owner}/${finalRepoName}`;

  // Brief pause if GitHub is finalizing initial auto_init ref
  await new Promise((r) => setTimeout(r, 900));

  // 3. Get HEAD commit SHA of default branch (main)
  const { data: refData } = await ghRequest<{ object: { sha: string } }>(
    params.githubToken,
    `/repos/${repoFullName}/git/ref/heads/main`
  );
  const baseCommitSha = refData.object.sha;

  // 4. Push all generated files in a single atomic Git Tree commit
  const treeItems = params.files.map((file) => ({
    path: file.path.replace(/^\/+/, ""),
    mode: "100644",
    type: "blob",
    content: file.content,
  }));

  // Ensure a clean .gitignore is always present in generated repos
  if (!treeItems.some((t) => t.path === ".gitignore")) {
    treeItems.push({
      path: ".gitignore",
      mode: "100644",
      type: "blob",
      content: "node_modules/\n.next/\nout/\n.env\n.env.*\n.DS_Store\n",
    });
  }

  const { data: treeData } = await ghRequest<{ sha: string }>(
    params.githubToken,
    `/repos/${repoFullName}/git/trees`,
    {
      method: "POST",
      body: JSON.stringify({
        base_tree: baseCommitSha,
        tree: treeItems,
      }),
    }
  );

  const { data: commitData } = await ghRequest<{ sha: string }>(
    params.githubToken,
    `/repos/${repoFullName}/git/commits`,
    {
      method: "POST",
      body: JSON.stringify({
        message: "feat: initial full-stack AI Website Builder generation",
        tree: treeData.sha,
        parents: [baseCommitSha],
      }),
    }
  );

  await ghRequest(params.githubToken, `/repos/${repoFullName}/git/refs/heads/main`, {
    method: "PATCH",
    body: JSON.stringify({ sha: commitData.sha, force: true }),
  });

  const repoUrl = `https://github.com/${repoFullName}`;
  // Official 1-Click Vercel Clone/Import Deploy URL
  const vercelDeployUrl = params.isPrivate
    ? `https://vercel.com/new/import?s=${encodeURIComponent(repoUrl)}&hasTrialAvailable=1`
    : `https://vercel.com/new/clone?repository-url=${encodeURIComponent(
        repoUrl
      )}&project-name=${encodeURIComponent(finalRepoName)}`;

  await appendWorkerLog(
    "WEB_BUILDER",
    "INFO",
    `Generated & pushed ${treeItems.length} files to GitHub repo ${repoFullName} with 1-click Vercel deploy ready.`,
    { repoFullName, private: params.isPrivate, fileCount: treeItems.length }
  );

  return {
    owner,
    repoFullName,
    repoUrl,
    vercelDeployUrl,
  };
}
