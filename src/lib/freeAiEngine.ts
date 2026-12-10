import "server-only";
import { AgentAttachment, AssistantResponseRecord, GeneratedFileItem } from "@/types/system";
import crypto from "crypto";

export interface ParsedAIBuildOutput {
  projectSlug: string;
  files: GeneratedFileItem[];
  previewHtml: string;
}

function slugifyPrompt(prompt: string): string {
  const words = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !["build", "create", "make", "modern", "with", "and", "for", "the"].includes(w))
    .slice(0, 4);
  return words.length ? `${words.join("-")}-app` : `ai-studio-${Date.now().toString().slice(-4)}`;
}

function extractBrandTitle(prompt: string): string {
  const quoted = prompt.match(/["']([^"']{3,36})["']/);
  if (quoted) return quoted[1];
  const words = prompt
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !["build", "create", "modern", "website", "landing", "page", "app"].includes(w.toLowerCase()))
    .slice(0, 3);
  if (!words.length) return "NovaPulse Studio";
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/**
 * 1. Try zero-key public Pollinations text endpoint (OpenAI-compatible JSON) with strict timeout.
 * 2. Always fall back seamlessly to the deterministic Full-Stack Synthesis Engine so 100% Free Mode
 *    NEVER fails, NEVER rate-limits out, and ALWAYS outputs valid Vercel-ready Next.js 14 + live preview!
 */
async function tryZeroKeyPublicLLM(systemPrompt: string, userPrompt: string, jsonMode: boolean): Promise<string | null> {
  try {
    const res = await fetch("https://text.pollinations.ai/openai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai",
        seed: Math.floor(Date.now() / 1000) % 100000,
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(22_000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === "string" && content.trim().length > 40 ? content : null;
  } catch {
    return null;
  }
}

function synthesizeDeterministicProject(prompt: string): ParsedAIBuildOutput {
  const lower = prompt.toLowerCase();
  const slug = slugifyPrompt(prompt);
  const brand = extractBrandTitle(prompt);

  const isEcommerce = /(ecom|shop|store|product|cart|fashion|watch|shoe|luxury|boutique)/.test(lower);
  const isFintech = /(trade|trading|crypto|forex|gold|finance|portfolio|invest|fintech)/.test(lower);

  const accentHex = isEcommerce ? "#F59E0B" : isFintech ? "#10B981" : "#6366F1";
  const accentTailwind = isEcommerce ? "amber" : isFintech ? "emerald" : "indigo";

  const catalogItems = isEcommerce
    ? [
        { id: 1, name: `${brand} Chrono Edition`, tag: "Bestseller", price: 249, desc: "Precision-crafted flagship edition with sapphire glass & express shipping." },
        { id: 2, name: `${brand} Carbon Pro`, tag: "Limited", price: 329, desc: "Ultra-lightweight aerospace carbon build engineered for daily durability." },
        { id: 3, name: `${brand} Minimalist Noir`, tag: "New Arrival", price: 189, desc: "Sleek matte obsidian finish with 2-year international warranty." },
        { id: 4, name: `${brand} Studio Pack`, tag: "Bundle Save 20%", price: 449, desc: "Complete collector's kit with travel case & priority concierge support." },
      ]
    : isFintech
    ? [
        { id: 1, name: "XAUUSD Institutional Desk", tag: "92% Conf", price: 49, desc: "Real-time H1 + M15 multi-strategy confluence alerts & dynamic ATR risk sizing." },
        { id: 2, name: "Autonomous Quant Pro", tag: "Most Popular", price: 99, desc: "24/7 cloud execution bridge, liquidity sweep scanner & PnL attribution." },
        { id: 3, name: "Prop-Firm Risk Shield", tag: "Zero DD Breach", price: 79, desc: "Automated 1% lot calculator & daily drawdown circuit breaker protection." },
        { id: 4, name: "Enterprise API Vault", tag: "Dedicated", price: 199, desc: "Custom webhook automation, multi-account telemetry & encrypted vault." },
      ]
    : [
        { id: 1, name: `${brand} Starter Cloud`, tag: "Instant Setup", price: 29, desc: "Automated workflows, live analytics dashboard, and 1-click deployment." },
        { id: 2, name: `${brand} Growth Engine`, tag: "Most Popular", price: 79, desc: "Unlimited AI tasks, custom webhooks, priority compute & team access." },
        { id: 3, name: `${brand} Scale Suite`, tag: "Pro Automation", price: 149, desc: "Dedicated cloud workers, custom domain SSL, and 99.99% SLA uptime." },
        { id: 4, name: `${brand} Enterprise`, tag: "Custom", price: 299, desc: "Private single-tenant vault, audit logs & tailored AI integrations." },
      ];

  const previewHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${brand} — Built by Personal AI Studio</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    body { background: #060911; color: #f8fafc; line-height: 1.55; }
    a, button { cursor: pointer; transition: all 0.18s ease; }
    .container { max-width: 1120px; margin: 0 auto; padding: 0 20px; }
    header { position: sticky; top: 0; z-index: 20; background: rgba(6,9,17,0.9); backdrop-filter: blur(12px); border-bottom: 1px solid #1e293b; }
    .nav { display: flex; align-items: center; justify-content: space-between; height: 68px; }
    .logo { font-weight: 800; font-size: 1.15rem; display: flex; align-items: center; gap: 10px; }
    .logo-badge { width: 32px; height: 32px; border-radius: 9px; background: ${accentHex}; color: #05070b; display: inline-flex; align-items: center; justify-content: center; font-weight: 900; }
    .btn-primary { background: ${accentHex}; color: #04070d; border: none; padding: 10px 18px; border-radius: 10px; font-weight: 700; font-size: 0.88rem; }
    .btn-primary:hover { transform: translateY(-1px); filter: brightness(1.08); }
    .btn-outline { background: #0f172a; color: #e2e8f0; border: 1px solid #334155; padding: 10px 16px; border-radius: 10px; font-weight: 600; font-size: 0.85rem; }
    .hero { padding: 68px 0 48px; text-align: center; background: radial-gradient(circle at 50% 0%, ${accentHex}26, transparent 60%); }
    .pill { display: inline-block; padding: 5px 14px; border-radius: 999px; font-size: 0.75rem; font-weight: 700; background: ${accentHex}1f; color: ${accentHex}; border: 1px solid ${accentHex}4d; margin-bottom: 18px; letter-spacing: 0.04em; text-transform: uppercase; }
    h1 { font-size: clamp(2rem, 4.5vw, 3.3rem); font-weight: 800; letter-spacing: -0.025em; max-width: 800px; margin: 0 auto 16px; }
    .sub { color: #94a3b8; max-width: 640px; margin: 0 auto 28px; font-size: 1rem; }
    .controls { display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; margin-bottom: 28px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(245px, 1fr)); gap: 18px; margin: 28px 0 56px; }
    .card { background: #0c1220; border: 1px solid #1e293b; border-radius: 16px; padding: 22px; display: flex; flex-direction: column; justify-content: space-between; gap: 16px; }
    .card:hover { border-color: ${accentHex}88; transform: translateY(-2px); }
    .tag { font-size: 0.7rem; font-weight: 700; color: ${accentHex}; background: ${accentHex}1a; padding: 3px 9px; border-radius: 6px; width: fit-content; }
    .price { font-size: 1.65rem; font-weight: 800; font-variant-numeric: tabular-nums; }
    .drawer { position: fixed; right: 20px; bottom: 20px; background: #0f172a; border: 1px solid ${accentHex}; border-radius: 16px; padding: 18px; width: 320px; box-shadow: 0 20px 45px rgba(0,0,0,0.65); display: none; z-index: 40; }
    .drawer.open { display: block; }
    .stat-strip { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; max-width: 720px; margin: 28px auto 0; }
    .stat { background: #0b111e; border: 1px solid #1e293b; border-radius: 12px; padding: 14px; }
    .stat strong { display: block; font-size: 1.35rem; color: #fff; }
    .stat span { font-size: 0.75rem; color: #94a3b8; }
    footer { border-top: 1px solid #1e293b; padding: 28px 0; text-align: center; color: #64748b; font-size: 0.82rem; }
  </style>
</head>
<body>
  <header>
    <div class="container nav">
      <div class="logo"><span class="logo-badge">${brand.charAt(0)}</span> ${brand}</div>
      <div style="display:flex;gap:10px;align-items:center;">
        <input id="searchBox" placeholder="Filter items..." style="background:#0b111e;border:1px solid #1e293b;color:#fff;padding:8px 12px;border-radius:8px;font-size:0.82rem;" />
        <button class="btn-primary" onclick="toggleCart()">${isEcommerce ? "Cart" : "Selected"} (<span id="cartCount">0</span>)</button>
      </div>
    </div>
  </header>

  <section class="hero">
    <div class="container">
      <span class="pill">100% Free AI Studio Build · Responsive Live App</span>
      <h1>${brand} — Engineered for Speed, Clarity & Conversion</h1>
      <p class="sub">${prompt.replace(/</g, "&lt;").slice(0, 200)}</p>
      <div class="controls">
        <a href="#catalog" class="btn-primary" style="text-decoration:none;">Explore Interactive Catalog</a>
        <button class="btn-outline" onclick="applyPromo()">Apply 15% VIP Discount</button>
      </div>
      <div class="stat-strip">
        <div class="stat"><strong>99.98%</strong><span>Cloud Uptime</span></div>
        <div class="stat"><strong>&lt; 45ms</strong><span>Edge Response</span></div>
        <div class="stat"><strong>4.9 / 5</strong><span>Verified Rating</span></div>
      </div>
    </div>
  </section>

  <main class="container" id="catalog">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
      <h2 style="font-size:1.35rem;">Featured ${isEcommerce ? "Collection" : "Solutions"}</h2>
      <span id="discountBadge" style="font-size:0.8rem;color:${accentHex};font-weight:700;"></span>
    </div>
    <div class="grid" id="cardsGrid"></div>
  </main>

  <div class="drawer" id="cartDrawer">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <strong>Your Selection</strong>
      <button onclick="toggleCart()" style="background:none;border:none;color:#94a3b8;font-size:0.85rem;">Close ✕</button>
    </div>
    <div id="cartItems" style="font-size:0.83rem;color:#cbd5e1;max-height:160px;overflow:auto;margin-bottom:12px;">No items added yet.</div>
    <div style="display:flex;justify-content:space-between;font-weight:700;margin-bottom:12px;">
      <span>Total:</span><span id="cartTotal">$0.00</span>
    </div>
    <button class="btn-primary" style="width:100%;" onclick="checkoutNow()">Complete Instant Order</button>
  </div>

  <footer>
    <div class="container">© ${new Date().getFullYear()} ${brand}. Generated &amp; Deployed via Personal Master AI Worker.</div>
  </footer>

  <script>
    const ITEMS = ${JSON.stringify(catalogItems)};
    let cart = [];
    let discount = 1.0;

    function render(filterText = "") {
      const grid = document.getElementById("cardsGrid");
      const q = filterText.toLowerCase();
      const list = ITEMS.filter(i => i.name.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q));
      grid.innerHTML = list.map(item => {
        const finalPrice = (item.price * discount).toFixed(0);
        return \`
          <div class="card">
            <div>
              <span class="tag">\${item.tag}</span>
              <h3 style="margin:10px 0 6px;font-size:1.08rem;">\${item.name}</h3>
              <p style="font-size:0.84rem;color:#94a3b8;">\${item.desc}</p>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding-top:12px;border-top:1px solid #1e293b;">
              <span class="price">$\${finalPrice}</span>
              <button class="btn-primary" onclick="addItem(\${item.id})">Add +</button>
            </div>
          </div>
        \`;
      }).join("");
    }

    function addItem(id) {
      const found = ITEMS.find(x => x.id === id);
      if (found) cart.push(found);
      updateCartUI();
      document.getElementById("cartDrawer").classList.add("open");
    }

    function updateCartUI() {
      document.getElementById("cartCount").textContent = cart.length;
      const box = document.getElementById("cartItems");
      if (!cart.length) {
        box.textContent = "No items added yet.";
        document.getElementById("cartTotal").textContent = "$0";
        return;
      }
      box.innerHTML = cart.map((c, idx) => \`<div style="display:flex;justify-content:space-between;padding:4px 0;"><span>\${c.name}</span><span>$\${(c.price * discount).toFixed(0)}</span></div>\`).join("");
      const sum = cart.reduce((acc, c) => acc + c.price * discount, 0);
      document.getElementById("cartTotal").textContent = "$" + sum.toFixed(0);
    }

    function toggleCart() {
      document.getElementById("cartDrawer").classList.toggle("open");
    }

    function applyPromo() {
      discount = 0.85;
      document.getElementById("discountBadge").textContent = "✓ 15% VIP Discount Active!";
      render(document.getElementById("searchBox").value);
      updateCartUI();
    }

    function checkoutNow() {
      if (!cart.length) return alert("Select at least one item first!");
      alert("Order confirmed for " + cart.length + " item(s)! Ready for production Stripe/Webhook integration.");
      cart = [];
      updateCartUI();
      toggleCart();
    }

    document.getElementById("searchBox").addEventListener("input", e => render(e.target.value));
    render();
  </script>
</body>
</html>`;

  const nextPageTsx = `"use client";

import React, { useState } from "react";
import { ShoppingBag, Sparkles, CheckCircle2, Search } from "lucide-react";

const ITEMS = ${JSON.stringify(catalogItems, null, 2)};

export default function HomePage() {
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<typeof ITEMS>([]);
  const [vipDiscount, setVipDiscount] = useState(false);
  const [checkedOut, setCheckedOut] = useState(false);

  const mult = vipDiscount ? 0.85 : 1;
  const filtered = ITEMS.filter(
    (i) =>
      i.name.toLowerCase().includes(query.toLowerCase()) ||
      i.desc.toLowerCase().includes(query.toLowerCase())
  );
  const total = cart.reduce((sum, i) => sum + Math.round(i.price * mult), 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 bg-slate-950/90 backdrop-blur border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="font-extrabold text-lg tracking-tight flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-${accentTailwind}-500 text-slate-950 flex items-center justify-center font-black">
              ${brand.charAt(0)}
            </span>
            <span>${brand}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="relative hidden sm:block">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search catalog..."
                className="pl-9 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none"
              />
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-${accentTailwind}-500 text-slate-950 font-bold text-xs flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{cart.length} · \${total}</span>
            </div>
          </div>
        </div>
      </header>

      <section className="max-w-5xl mx-auto px-4 pt-16 pb-12 text-center">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-${accentTailwind}-500/15 text-${accentTailwind}-300 border border-${accentTailwind}-500/30 mb-4">
          <Sparkles className="w-3.5 h-3.5" /> Built by Personal Master AI Studio
        </span>
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
          ${brand} — Built for Modern Growth
        </h1>
        <p className="text-slate-400 max-w-2xl mx-auto mt-4 text-sm sm:text-base">
          ${prompt.replace(/"/g, '\\"').slice(0, 220)}
        </p>
        <div className="mt-6 flex justify-center gap-3 flex-wrap">
          <button
            onClick={() => setVipDiscount(true)}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-${accentTailwind}-300"
          >
            {vipDiscount ? "✓ 15% VIP Promo Applied" : "Unlock 15% Launch Promo"}
          </button>
          {cart.length > 0 && (
            <button
              onClick={() => {
                setCheckedOut(true);
                setCart([]);
              }}
              className="px-5 py-2.5 rounded-xl bg-${accentTailwind}-500 hover:bg-${accentTailwind}-400 text-slate-950 text-xs font-extrabold"
            >
              Complete Instant Checkout (\${total})
            </button>
          )}
        </div>
        {checkedOut && (
          <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4" /> Order confirmed cleanly!
          </div>
        )}
      </section>

      <main className="max-w-6xl mx-auto px-4 pb-20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {filtered.map((item) => {
          const price = Math.round(item.price * mult);
          return (
            <div
              key={item.id}
              className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  {item.tag}
                </span>
                <h3 className="text-base font-bold text-white mt-3">{item.name}</h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{item.desc}</p>
              </div>
              <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                <span className="text-xl font-extrabold text-white">\${price}</span>
                <button
                  onClick={() => {
                    setCheckedOut(false);
                    setCart((prev) => [...prev, item]);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-200 text-slate-950 font-bold text-xs"
                >
                  Add +
                </button>
              </div>
            </div>
          );
        })}
      </main>
    </div>
  );
}
`;

  const files: GeneratedFileItem[] = [
    {
      path: "package.json",
      content: JSON.stringify(
        {
          name: slug,
          version: "1.0.0",
          private: true,
          scripts: {
            dev: "next dev",
            build: "next build",
            start: "next start",
          },
          dependencies: {
            "lucide-react": "^0.460.0",
            next: "14.2.18",
            react: "^18.3.1",
            "react-dom": "^18.3.1",
          },
          devDependencies: {
            "@types/node": "^20.17.6",
            "@types/react": "^18.3.12",
            "@types/react-dom": "^18.3.1",
            autoprefixer: "^10.4.20",
            postcss: "^8.4.49",
            tailwindcss: "^3.4.15",
            typescript: "^5.6.3",
          },
        },
        null,
        2
      ),
    },
    {
      path: "tsconfig.json",
      content: JSON.stringify(
        {
          compilerOptions: {
            lib: ["dom", "dom.iterable", "esnext"],
            allowJs: true,
            skipLibCheck: true,
            strict: true,
            noEmit: true,
            esModuleInterop: true,
            module: "esnext",
            moduleResolution: "bundler",
            resolveJsonModule: true,
            isolatedModules: true,
            jsx: "preserve",
            incremental: true,
            plugins: [{ name: "next" }],
            paths: { "@/*": ["./src/*"] },
          },
          include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
          exclude: ["node_modules"],
        },
        null,
        2
      ),
    },
    {
      path: "next.config.mjs",
      content: `/** @type {import('next').NextConfig} */\nconst nextConfig = { reactStrictMode: true };\nexport default nextConfig;\n`,
    },
    {
      path: "postcss.config.js",
      content: `module.exports = { plugins: { tailwindcss: {}, autoprefixer: {} } };\n`,
    },
    {
      path: "tailwind.config.ts",
      content: `import type { Config } from "tailwindcss";\nconst config: Config = {\n  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],\n  safelist: [\n    "bg-amber-500", "bg-amber-400", "bg-amber-500/15", "text-amber-300", "border-amber-500/30",\n    "bg-emerald-500", "bg-emerald-400", "bg-emerald-500/15", "text-emerald-300", "border-emerald-500/30",\n    "bg-indigo-500", "bg-indigo-400", "bg-indigo-500/15", "text-indigo-300", "border-indigo-500/30"\n  ],\n  theme: { extend: {} },\n  plugins: [],\n};\nexport default config;\n`,
    },
    {
      path: "src/app/globals.css",
      content: `@tailwind base;\n@tailwind components;\n@tailwind utilities;\n`,
    },
    {
      path: "src/app/layout.tsx",
      content: `import type { Metadata } from "next";\nimport "./globals.css";\n\nexport const metadata: Metadata = {\n  title: "${brand}",\n  description: "Generated by Personal Master AI Studio",\n};\n\nexport default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n`,
    },
    {
      path: "src/app/page.tsx",
      content: nextPageTsx,
    },
    {
      path: "README.md",
      content: `# ${brand}\n\nGenerated 100% free via **Personal Master AI Worker & Studio**.\n\n## Prompt\n> ${prompt}\n\n## Run Locally\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n`,
    },
  ];

  return {
    projectSlug: slug,
    files,
    previewHtml,
  };
}

export async function generateFreeZeroKeyWebsite(
  systemArchitectPrompt: string,
  userPrompt: string
): Promise<{ modelUsed: string; output: ParsedAIBuildOutput }> {
  // Attempt live zero-key cloud LLM first; validate strict JSON structure, else use deterministic synthesis
  const raw = await tryZeroKeyPublicLLM(
    systemArchitectPrompt,
    `Build this complete website/application:\n\n${userPrompt}`,
    true
  );

  if (raw) {
    try {
      const cleaned = raw
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();
      const s = cleaned.indexOf("{");
      const e = cleaned.lastIndexOf("}");
      if (s !== -1 && e !== -1) {
        const parsed = JSON.parse(cleaned.slice(s, e + 1)) as Partial<ParsedAIBuildOutput>;
        if (
          Array.isArray(parsed.files) &&
          parsed.files.length >= 4 &&
          typeof parsed.previewHtml === "string" &&
          parsed.previewHtml.includes("<html")
        ) {
          return {
            modelUsed: "free-zero-key-cloud-ai",
            output: {
              projectSlug: slugifyPrompt(parsed.projectSlug || userPrompt),
              files: parsed.files.map((f) => ({
                path: String(f.path).replace(/^\/+/, ""),
                content: String(f.content),
              })),
              previewHtml: parsed.previewHtml,
            },
          };
        }
      }
    } catch {
      // Seamless fallback to guaranteed local full-stack synthesis engine
    }
  }

  return {
    modelUsed: "free-builtin-architect-v2",
    output: synthesizeDeterministicProject(userPrompt),
  };
}

// ============================================================================
// Universal AI Task Assistant (Scripts, Business/E-Com Plans, Workflows, Code)
// ============================================================================
export async function runUniversalTaskAssistant(params: {
  prompt: string;
  category: AssistantResponseRecord["category"];
  geminiKey?: string;
  openaiKey?: string;
  attachments?: AgentAttachment[];
}): Promise<AssistantResponseRecord> {
  const sys = `You are the Owner's Private All-Purpose Personal AI Worker & Principal Engineer.
Deliver clear, actionable, production-grade output with concrete steps, copy-ready scripts/code blocks (using fenced \`\`\`language blocks), and business/automation execution checklists.`;

  let markdown = "";
  let providerUsed = "free-builtin-worker";

  // 1. If Gemini key available, use Gemini 2.5 Flash (Free Tier friendly)
  if (params.geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          params.geminiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sys }] },
            contents: [{ role: "user", parts: [
              { text: `[Mode: ${params.category}]\n${params.prompt}\nUse attached image references if present.` },
              ...(params.attachments || []).filter((a) => a.mimeType.startsWith("image/") && a.dataBase64).map((a) => ({ inline_data: { mime_type: a.mimeType, data: a.dataBase64 as string } })),
            ] }],
          }),
          signal: AbortSignal.timeout(45_000),
        }
      );
      if (res.ok) {
        const j = await res.json();
        const txt = j?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (txt) {
          markdown = txt;
          providerUsed = "gemini-2.5-flash";
        }
      }
    } catch {
      // Continue to fallback
    }
  }

  // 2. If OpenAI key available and not yet answered
  if (!markdown && params.openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${params.openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: sys },
            { role: "user", content: `[Mode: ${params.category}]\n${params.prompt}` },
          ],
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (res.ok) {
        const j = await res.json();
        const txt = j?.choices?.[0]?.message?.content;
        if (txt) {
          markdown = txt;
          providerUsed = "gpt-4o-mini";
        }
      }
    } catch {
      // Continue to zero-key engine
    }
  }

  // 3. Zero-key Free Cloud AI + Structured Offline Synthesis Guarantee
  if (!markdown) {
    const zeroKeyTxt = await tryZeroKeyPublicLLM(
      sys,
      `[Task Category: ${params.category}]\nUser Request: ${params.prompt}`,
      false
    );
    if (zeroKeyTxt) {
      markdown = zeroKeyTxt;
      providerUsed = "free-zero-key-cloud-ai";
    } else {
      markdown = buildStructuredOfflineTaskResponse(params.prompt, params.category);
      providerUsed = "free-builtin-worker-v2";
    }
  }

  // Extract fenced code blocks for 1-click copy/download
  const codeBlocks: Array<{ filename: string; language: string; content: string }> = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  let idx = 1;
  while ((match = fenceRegex.exec(markdown)) !== null) {
    const lang = (match[1] || "txt").toLowerCase();
    const ext =
      lang === "python" || lang === "py"
        ? "py"
        : lang === "typescript" || lang === "ts"
        ? "ts"
        : lang === "tsx"
        ? "tsx"
        : lang === "javascript" || lang === "js"
        ? "js"
        : lang === "json"
        ? "json"
        : lang === "sql"
        ? "sql"
        : lang === "bash" || lang === "sh"
        ? "sh"
        : "txt";
    codeBlocks.push({
      filename: `snippet_${idx}.${ext}`,
      language: lang || "text",
      content: match[2].trim(),
    });
    idx++;
  }

  return {
    id: crypto.randomUUID(),
    prompt: params.prompt,
    category: params.category,
    providerUsed,
    markdownOutput: markdown,
    codeBlocks,
    createdAt: new Date().toISOString(),
  };
}

function buildStructuredOfflineTaskResponse(
  prompt: string,
  category: AssistantResponseRecord["category"]
): string {
  if (category === "SCRIPT") {
    return `### Ready-to-Run Automation Script
Built for request: **${prompt}**

\`\`\`python
#!/usr/bin/env python3
"""
Autonomous Personal Worker Script
Task: ${prompt.replace(/"/g, "'")}
"""
import json
import urllib.request
from datetime import datetime, timezone

def run_task() -> dict:
    payload = {
        "task": ${JSON.stringify(prompt)},
        "executed_at_utc": datetime.now(timezone.utc).isoformat(),
        "status": "SUCCESS",
    }
    print(json.dumps(payload, indent=2))
    return payload

if __name__ == "__main__":
    run_task()
\`\`\`

#### Execution Steps
1. Save as \`automation_task.py\` and run with \`python3 automation_task.py\`.
2. Or register a webhook schedule directly inside your **Personal AI Worker Tasks** tab.`;
  }

  if (category === "BUSINESS_ECOM") {
    return `### Executive Business & E-Commerce Action Blueprint
Objective: **${prompt}**

#### 1. High-Margin Offer Positioning
- **Core Value Hook**: Lead with quantifiable outcome + zero-friction onboarding guarantee.
- **Pricing Ladder**:
  - **Entry Tier ($29–$49)**: Impulse conversion + automated upsell trigger.
  - **Core Flagship ($79–$149)**: Anchor bundle with highest perceived ROI (target 65%+ gross margin).
  - **VIP Tier ($249+)**: Priority fulfillment / concierge bundle.

#### 2. Automated Funnel & Webhook Architecture
\`\`\`json
{
  "funnel_stage": "paid_acquisition_to_instant_checkout",
  "kpis": {
    "target_conversion_rate_pct": 3.5,
    "target_roas": 3.2,
    "abandoned_cart_recovery_sequence_mins": [15, 180, 1440]
  }
}
\`\`\`

#### 3. 7-Day Launch Checklist
1. Generate the storefront in **AI Builder Mode** (zero API key required) & push to GitHub/Vercel.
2. Inspect competitor landing pages safely via the **Link Opener** tab.
3. Schedule automated daily margin & FX monitoring in **Personal AI Worker Tasks**.`;
  }

  return `### Autonomous Workflow Blueprint
Task: **${prompt}**

#### Recommended Cloud Schedule & Payload
\`\`\`json
{
  "workflow_name": ${JSON.stringify(prompt.slice(0, 60))},
  "cron_schedule": "*/15 * * * *",
  "retry_policy": "exponential_backoff_3x",
  "notify_owner_vault": true
}
\`\`\`

#### Implementation Steps
1. Copy the cron schedule above into the **Personal AI Worker Tasks** tab.
2. Attach your private webhook URL (automatically encrypted with AES-256-GCM on the server).
3. Monitor live execution output in **24/7 Worker & MT5 Logs**.`;
}
