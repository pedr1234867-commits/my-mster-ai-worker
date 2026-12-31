import "server-only";
import {
  invalidateCachePrefixes,
  resilientCachedRead,
} from "@/lib/resilienceEngine";
import { getServerSupabase } from "@/lib/store";
import type { MkEcomProduct, MkLifeTask, MkMemoryEntry, MkMentalityLesson } from "@/types/system";

function db() {
  const client = getServerSupabase();
  if (!client) {
    throw new Error("SUPABASE_NOT_CONFIGURED: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.");
  }
  return client;
}

function ensure<T>(data: T | null, error: { message: string } | null, table: string): T {
  if (error) throw new Error(`SUPABASE_${table.toUpperCase()}_ERROR: ${error.message}`);
  if (data === null) throw new Error(`SUPABASE_${table.toUpperCase()}_EMPTY_RESPONSE`);
  return data;
}

function words(value: string): string[] {
  const found = (value.toLowerCase().match(/[a-z0-9_\u0600-\u06ff]+/g) || []).filter((w) => w.length > 2);
  return found.filter((word, index) => found.indexOf(word) === index);
}

function classifyTags(text: string): string[] {
  const s = text.toLowerCase();
  const tags: string[] = [];
  if (/(trade|trading|xau|gold|forex|mt5|stop.?loss|entry|exit|buy|sell|rsi|ema|risk)/i.test(s)) tags.push("trading");
  if (/(etsy|amazon|shopify|product|supplier|shipping|ads|listing|profit|e.?com|sale)/i.test(s)) tags.push("ecommerce");
  if (/(personal|family|health|home|ghar|sehat|zaati)/i.test(s)) tags.push("personal");
  if (/(work|kaam|project|client|meeting|task|deadline|office)/i.test(s)) tags.push("kaam");
  const finalTags = tags.length ? tags : ["personal"];
  return finalTags.filter((tag, index) => finalTags.indexOf(tag) === index);
}

export function classifyQuickEntry(text: string): "TASK" | "DECISION" | "NOTE" {
  const s = text.toLowerCase().trim();
  if (/^(todo|task|remind me|reminder|karna hai|mujhe .* karna|kal .* (kar|bhej|call|submit)|deadline)/i.test(s) || /\b(need to|have to|must|finish|complete|submit|call|buy|send|remind)\b/i.test(s)) return "TASK";
  if (/^(decision|faisla|decided|i decided|maine faisla)/i.test(s) || /\b(decided to|faisla kiya|choose|chose|will invest|will buy)\b/i.test(s)) return "DECISION";
  return "NOTE";
}

export function makeMemoryCounterView(text: string, memories: MkMemoryEntry[], lessons: MkMentalityLesson[]) {
  const incoming = words(text);
  for (const m of memories) {
    if (m.entry_type !== "MISTAKE" && !m.lesson_learned) continue;
    const past = words(`${m.title} ${m.content} ${m.tags.join(" ")}`);
    const overlap = incoming.filter((w) => past.indexOf(w) >= 0);
    if (overlap.length >= 2) return `Pichli baar aapne yeh milti-julti ghalti/baat note ki thi: “${m.title}”. ${m.lesson_learned || m.content}`;
  }
  const s = text.toLowerCase();
  const trigger = /(fomo|jaldbazi|revenge|lalach|all.?in|bulk order|bulk buy)/i.test(s);
  if (trigger) return "Rule check: jaldbazi/FOMO ya bulk-buy risk ka ishara hai. Pehle apna risk aur chhota test plan verify karein.";
  const active = lessons.find((l) => l.is_active_rule && l.result === "LOSS" && s.includes(l.symbol.toLowerCase()));
  if (active) return `Mk rule reminder (${active.symbol}): ${active.future_rule}`;
  return "Saved. Agar yeh faisla hai, worst-case risk aur review date bhi yaad rakhein.";
}

export async function getMkOsSnapshot(): Promise<{
  storageMode: "SUPABASE_CONNECTED";
  memories: MkMemoryEntry[];
  lifeTasks: MkLifeTask[];
  tradingJournal: Record<string, unknown>[];
  ecomProducts: MkEcomProduct[];
  lessons: MkMentalityLesson[];
}> {
  return resilientCachedRead(
    {
      key: "mk_os_snapshot",
      lkgKey: "mk_os_snapshot_lkg",
      ttlMs: 20_000,
      breakerName: "supabase_mk_os",
      timeoutMs: 8000,
      isHealthyResult: () => true,
    },
    async () => {
      const client = db();
      const [mem, tasks, journal, products, lessons] = await Promise.all([
        client.from("mk_notes_memory").select("*").order("created_at", { ascending: false }).limit(200),
        client.from("mk_tasks_projects").select("*").order("created_at", { ascending: false }).limit(200),
        client.from("mk_trading_journal").select("*").order("opened_at", { ascending: false }).limit(500),
        client.from("mk_products_os").select("*").order("created_at", { ascending: false }).limit(200),
        client.from("mk_mentality_lessons").select("*").order("created_at", { ascending: false }).limit(200),
      ]);
      return {
        storageMode: "SUPABASE_CONNECTED",
        memories: ensure(mem.data, mem.error, "mk_notes_memory") as MkMemoryEntry[],
        lifeTasks: ensure(tasks.data, tasks.error, "mk_tasks_projects") as MkLifeTask[],
        tradingJournal: ensure(journal.data, journal.error, "mk_trading_journal") as Record<string, unknown>[],
        ecomProducts: (ensure(products.data, products.error, "mk_products_os") as MkEcomProduct[]).map((p) => ({
          ...p,
          landed_cost: Number(p.landed_cost ?? p.unit_product_cost ?? 0),
          ads_fees_total: Number(p.ads_fees_total ?? 0),
          selling_price: Number(p.selling_price ?? 0),
          units_sold: Number(p.units_sold ?? 0),
        } as MkEcomProduct)),
        lessons: ensure(lessons.data, lessons.error, "mk_mentality_lessons") as MkMentalityLesson[],
      };
    }
  );
}

export async function quickAddMkEntry(text: string) {
  const content = text.trim();
  if (!content) throw new Error("Entry is empty.");
  const client = db();
  const { memories, lessons } = await getMkOsSnapshot();
  const kind = classifyQuickEntry(content);
  const tags = classifyTags(content);
  if (kind === "TASK") {
    const horizon: MkLifeTask["horizon"] = /\b(month|mahine|monthly)\b/i.test(content) ? "MONTH" : /\b(week|haft|sunday|jumma)\b/i.test(content) ? "WEEK" : "TODAY";
    const { data, error } = await client.from("mk_tasks_projects").insert({
      title: content,
      horizon,
      project_name: tags.includes("ecommerce") ? "E-Commerce" : tags.includes("trading") ? "Trading" : "General",
      steps: [],
      deadline: null,
      reminder_text: "",
      night_review: "",
      completed: false,
      tags,
    }).select("*").single();
    return ensure(data, error, "mk_tasks_projects");
  }
  const entryType = kind === "DECISION" ? "DECISION" : "NOTE";
  const { data, error } = await client.from("mk_notes_memory").insert({
    entry_type: entryType,
    title: content.slice(0, 120),
    content,
    tags,
    thinking_why: "",
    risk_noted: "",
    outcome_result: "",
    lesson_learned: "",
    ai_counter_view: makeMemoryCounterView(content, memories, lessons),
    is_pinned_lesson: false,
  }).select("*").single();
  return ensure(data, error, "mk_notes_memory");
}

export async function addSimpleProduct(input: { product_name: string; product_link: string; landed_cost: number; selling_price: number; ads_fees_total: number }) {
  const client = db();
  const { data: existing, error: readError } = await client.from("mk_products_os").select("product_name,landed_cost,unit_product_cost,final_verdict,ai_warning,what_went_wrong,category").order("created_at", { ascending: false }).limit(200);
  if (readError) throw new Error(`SUPABASE_PRODUCTS_READ_ERROR: ${readError.message}`);
  const prior = (existing || []).find((p: Record<string, unknown>) => {
    const pastName = words(String(p.product_name || ""));
    const sameName = words(input.product_name).filter((w) => pastName.indexOf(w) >= 0).length >= 1;
    return sameName && (p.final_verdict === "STOP_KILL" || Number(p.landed_cost ?? p.unit_product_cost ?? 0) >= input.selling_price);
  });
  const warning = prior ? `Past comparison: “${prior.product_name}” was marked as failed / loss-risk before. ${prior.what_went_wrong || prior.ai_warning || "Recheck the unit economics before testing."}` : "No matching past loss record found.";
  const { data, error } = await client.from("mk_products_os").insert({
    product_name: input.product_name.trim(),
    product_link: input.product_link.trim(),
    landed_cost: input.landed_cost,
    unit_product_cost: input.landed_cost,
    selling_price: input.selling_price,
    ads_fees_total: input.ads_fees_total,
    units_sold: 0,
    ai_warning: warning,
    category: "E-commerce",
    platform: "ETSY",
    status: "IDEA",
    quantity_bought: 1,
    final_verdict: "TESTING",
  }).select("*").single();
  return ensure(data, error, "mk_products_os");
}

export async function patchMkOsItem(target: "TASK" | "PRODUCT", id: string, patch: Record<string, unknown>) {
  const table = target === "TASK" ? "mk_tasks_projects" : "mk_products_os";
  const allowed = target === "TASK" ? ["completed", "steps", "night_review"] : ["units_sold", "final_verdict"];
  const clean = Object.fromEntries(Object.entries(patch).filter(([key]) => allowed.includes(key)));
  const { data, error } = await db().from(table).update(clean).eq("id", id).select("id").single();
  ensure(data, error, table);
}
