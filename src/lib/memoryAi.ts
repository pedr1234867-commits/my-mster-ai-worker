import "server-only";
import {
  getMemoryHealthReport,
  retrieveRelevantMemories,
} from "@/lib/cognitiveMemory";
import type {
  AssociativeMemoryMatch,
  EpisodicMemoryItem,
  LongTermMemoryRecord,
  MemoryAiResearchQuery,
  MemoryAiResearchReport,
  MemoryEvidenceLink,
  MemoryHealthReport,
  MemoryQualityAuditReport,
  MemoryQualityIssue,
  MemoryRetrievalResult,
  SemanticKnowledgeCluster,
  TradeExperienceRecord,
} from "@/types/system";

/**
 * PHASE 3 — ADVANCED MEMORY AI (Read-Only Historical Research Layer)
 *
 * Uses Phase 1 Permanent Memory (`ai_memory_experiences`, `ai_memory_long_term`,
 * `ai_memory_short_term`) and health diagnostics exclusively via read-only calls.
 * - Zero new database tables.
 * - Zero mutations, zero new active trading rules, zero execution logic changes.
 */

function buildEvidenceLink(
  exp: TradeExperienceRecord,
  ltByTradeId: Map<number, LongTermMemoryRecord>
): MemoryEvidenceLink {
  const signalId =
    typeof exp.market_conditions?.signal_id === "string"
      ? exp.market_conditions.signal_id
      : null;
  const lt = ltByTradeId.get(exp.trade_ticket) ?? null;
  // Retrieve verified lesson linkage across experience observations OR linked ai_memory_long_term records
  // without ever fabricating missing upstream signal_id snapshots.
  const lessonId =
    typeof exp.observations?.lesson_id === "string" && exp.observations.lesson_id.trim() !== ""
      ? exp.observations.lesson_id
      : typeof lt?.source_lesson_id === "string" && lt.source_lesson_id.trim() !== ""
      ? lt.source_lesson_id
      : typeof exp.observations?.lesson_signature === "string" &&
          exp.observations.lesson_signature.trim() !== ""
      ? exp.observations.lesson_signature
      : lt
      ? lt.memory_key
      : null;

  const sourceTables = ["trade_history", "ai_memory_experiences"];
  if (signalId) sourceTables.push("signals");
  if (lessonId) sourceTables.push("mk_mentality_lessons");
  if (lt) sourceTables.push("ai_memory_long_term");

  return {
    tradeTicket: exp.trade_ticket,
    experienceId: exp.id,
    contentSha256: exp.content_sha256,
    signalId,
    lessonId,
    longTermMemoryKey: lt ? lt.memory_key : null,
    sourceTables,
  };
}

function buildEpisodicItem(
  exp: TradeExperienceRecord,
  ltByTradeId: Map<number, LongTermMemoryRecord>
): EpisodicMemoryItem {
  const evidence = buildEvidenceLink(exp, ltByTradeId);
  const rsi = exp.market_conditions?.rsi_14;
  const conf = exp.market_conditions?.confluence_count;
  const hasIndicators =
    exp.market_conditions?.observation_status === "SIGNAL_MATCHED" &&
    rsi !== undefined;

  const indicatorSnippet = hasIndicators
    ? `RSI-14=${Number(rsi).toFixed(1)}, Confluence=${String(conf ?? "—")}/8`
    : "No linked entry indicator snapshot";

  const verifiedFactSummary =
    `Ticket #${exp.trade_ticket} · ${exp.symbol} ${exp.side} (${exp.timeframe}, ${exp.session_tag}) · ` +
    `Entry ${exp.entry_price} -> Exit ${exp.close_price} · ` +
    `Outcome: ${exp.outcome} (${exp.pnl_usd >= 0 ? "+" : "-"}$${Math.abs(exp.pnl_usd).toFixed(2)}) · ` +
    `${indicatorSnippet}`;

  const reasonWhy =
    typeof exp.observations?.lesson_reason_why === "string"
      ? exp.observations.lesson_reason_why
      : null;
  const futureRule =
    typeof exp.observations?.lesson_future_rule === "string"
      ? exp.observations.lesson_future_rule
      : null;

  const recordedInterpretation = reasonWhy
    ? futureRule
      ? `${reasonWhy} | Stored Rule: ${futureRule}`
      : reasonWhy
    : futureRule;

  return {
    experience: exp,
    evidence,
    verifiedFactSummary,
    recordedInterpretation,
    epistemicTags: {
      pricesAndOutcome: "VERIFIED_FACT",
      indicatorSnapshot: hasIndicators ? "VERIFIED_FACT" : "MISSING",
      postMortemNarrative: recordedInterpretation ? "AI_INTERPRETATION" : "MISSING",
    },
  };
}

function buildSemanticClusters(
  experiences: TradeExperienceRecord[],
  longTermRules: LongTermMemoryRecord[]
): SemanticKnowledgeCluster[] {
  const clusters: SemanticKnowledgeCluster[] = [];

  const ltByTradeId = new Map<number, LongTermMemoryRecord>();
  for (const rule of longTermRules) {
    const tid = Number(rule.evidence?.trade_id);
    if (Number.isFinite(tid) && tid > 0) {
      ltByTradeId.set(tid, rule);
    }
  }

  const addDimensionClusters = (
    dimension: "SYMBOL" | "STRATEGY" | "SESSION",
    keyFn: (e: TradeExperienceRecord) => string
  ) => {
    const grouped = new Map<string, TradeExperienceRecord[]>();
    for (const exp of experiences) {
      const k = keyFn(exp) || "UNSPECIFIED";
      const list = grouped.get(k) ?? [];
      list.push(exp);
      grouped.set(k, list);
    }

    for (const [label, group] of Array.from(grouped.entries())) {
      const wins = group.filter((g) => g.outcome === "WIN").length;
      const losses = group.filter((g) => g.outcome === "LOSS").length;
      const netPnl = Number(group.reduce((s, g) => s + g.pnl_usd, 0).toFixed(2));
      const linkedLessons: SemanticKnowledgeCluster["linkedLessons"] = [];

      for (const g of group) {
        const lt = ltByTradeId.get(g.trade_ticket);
        if (lt && linkedLessons.length < 6) {
          linkedLessons.push({
            memoryKey: lt.memory_key,
            title: lt.title,
            category: lt.category,
            ruleOrInsight: lt.rule_or_insight,
            isActive: lt.is_active,
            sourceTradeTicket: g.trade_ticket,
          });
        }
      }

      const activeLossRulesCount = group.filter((g) => {
        const lt = ltByTradeId.get(g.trade_ticket);
        return lt && lt.category === "LOSS_RULE" && lt.is_active;
      }).length;

      clusters.push({
        clusterKey: `${dimension}:${label}`,
        dimension,
        label,
        totalObservations: group.length,
        wins,
        losses,
        winRatePct:
          group.length > 0 ? Number(((wins / group.length) * 100).toFixed(1)) : 0,
        netPnlUsd: netPnl,
        activeLossRulesCount,
        linkedLessons,
        epistemicTag: linkedLessons.length > 0 ? "AI_INTERPRETATION" : "VERIFIED_FACT",
      });
    }
  };

  addDimensionClusters("SYMBOL", (e) => e.symbol);
  addDimensionClusters("STRATEGY", (e) => e.strategy_name);
  addDimensionClusters("SESSION", (e) => e.session_tag);

  return clusters.sort((a, b) => b.totalObservations - a.totalObservations);
}

function buildAssociativeMatches(
  anchor: TradeExperienceRecord | null,
  corpus: TradeExperienceRecord[],
  ltByTradeId: Map<number, LongTermMemoryRecord>
): {
  anchorTicket: number | null;
  anchorSummary: string;
  matches: AssociativeMemoryMatch[];
} {
  if (!anchor) {
    return {
      anchorTicket: null,
      anchorSummary: "No historical anchor trade available.",
      matches: [],
    };
  }

  const anchorRsi =
    typeof anchor.market_conditions?.rsi_14 === "number"
      ? anchor.market_conditions.rsi_14
      : Number(anchor.market_conditions?.rsi_14);

  const scored: AssociativeMemoryMatch[] = [];
  for (const cand of corpus) {
    if (cand.trade_ticket === anchor.trade_ticket) continue;

    let score = 0;
    const similarities: string[] = [];
    const differences: string[] = [];

    if (cand.symbol === anchor.symbol) {
      score += 30;
      similarities.push(`Same symbol (${cand.symbol})`);
    } else {
      differences.push(`Different symbol (${cand.symbol} vs ${anchor.symbol})`);
    }

    if (cand.side === anchor.side) {
      score += 20;
      similarities.push(`Same direction (${cand.side})`);
    } else {
      differences.push(`Opposite direction (${cand.side} vs ${anchor.side})`);
    }

    if (cand.strategy_name === anchor.strategy_name) {
      score += 20;
      similarities.push(`Same strategy (${cand.strategy_name})`);
    } else {
      differences.push(`Different strategy (${cand.strategy_name})`);
    }

    if (cand.session_tag === anchor.session_tag) {
      score += 15;
      similarities.push(`Same UTC session (${cand.session_tag})`);
    } else {
      differences.push(`Different session (${cand.session_tag} vs ${anchor.session_tag})`);
    }

    if (cand.timeframe === anchor.timeframe) {
      score += 5;
      similarities.push(`Same timeframe (${cand.timeframe})`);
    } else {
      differences.push(`Different timeframe (${cand.timeframe} vs ${anchor.timeframe})`);
    }

    const candRsi = Number(cand.market_conditions?.rsi_14);
    if (Number.isFinite(anchorRsi) && Number.isFinite(candRsi)) {
      const delta = Math.abs(anchorRsi - candRsi);
      if (delta <= 8) {
        score += 10;
        similarities.push(
          `Similar RSI-14 (${candRsi.toFixed(1)} vs ${anchorRsi.toFixed(1)})`
        );
      } else {
        differences.push(
          `RSI-14 divergence (${candRsi.toFixed(1)} vs ${anchorRsi.toFixed(1)})`
        );
      }
    }

    if (cand.outcome === anchor.outcome) {
      similarities.push(
        `Matching outcome (${cand.outcome}: ${cand.pnl_usd >= 0 ? "+" : "-"}$${Math.abs(cand.pnl_usd).toFixed(2)})`
      );
    } else {
      differences.push(
        `Contrasting outcome (${cand.outcome} ${cand.pnl_usd >= 0 ? "+" : "-"}$${Math.abs(cand.pnl_usd).toFixed(2)} vs anchor ${anchor.outcome} ${anchor.pnl_usd >= 0 ? "+" : "-"}$${Math.abs(anchor.pnl_usd).toFixed(2)})`
      );
    }

    if (score >= 30) {
      scored.push({
        anchorTicket: anchor.trade_ticket,
        anchorLabel: `#${anchor.trade_ticket} ${anchor.symbol} ${anchor.side} (${anchor.outcome})`,
        candidate: cand,
        evidence: buildEvidenceLink(cand, ltByTradeId),
        similarityScore: Math.min(100, score),
        similarities,
        differences,
        epistemicTag: "UNCERTAIN_HYPOTHESIS",
      });
    }
  }

  scored.sort((a, b) => b.similarityScore - a.similarityScore);

  return {
    anchorTicket: anchor.trade_ticket,
    anchorSummary:
      `Anchor #${anchor.trade_ticket}: ${anchor.symbol} ${anchor.side} · ${anchor.strategy_name} · ` +
      `${anchor.session_tag} -> ${anchor.outcome} (${anchor.pnl_usd >= 0 ? "+" : "-"}$${Math.abs(anchor.pnl_usd).toFixed(2)})`,
    matches: scored.slice(0, 8),
  };
}

function buildQualityAudit(
  experiences: TradeExperienceRecord[],
  longTermRules: LongTermMemoryRecord[],
  tradeHistoryTotal: number
): MemoryQualityAuditReport {
  const issues: MemoryQualityIssue[] = [];
  const expTicketSet = new Set(experiences.map((e) => e.trade_ticket));

  // 1. INCOMPLETE checks
  const missingReasoning = experiences.filter(
    (e) => !e.original_reasoning || e.original_reasoning.trim() === ""
  );
  const missingSignalSnapshot = experiences.filter(
    (e) => e.market_conditions?.observation_status !== "SIGNAL_MATCHED"
  );
  const missingSlTp = experiences.filter(
    (e) => e.stop_loss === null || e.take_profit === null
  );
  const unspecifiedSessionRules = longTermRules.filter(
    (r) => !r.session_tag || r.session_tag === "UNSPECIFIED_SESSION"
  );

  if (missingReasoning.length > 0) {
    issues.push({
      issueId: "incomplete:original_reasoning",
      severity: "WARN",
      category: "INCOMPLETE",
      title: "Experiences missing original entry reasoning",
      detail: `${missingReasoning.length} experience(s) lack a linked entry rationale and are left null without fabrication.`,
      affectedTickets: missingReasoning.map((e) => e.trade_ticket),
      affectedMemoryKeys: [],
      epistemicTag: "VERIFIED_FACT",
    });
  }
  if (missingSignalSnapshot.length > 0) {
    issues.push({
      issueId: "incomplete:signal_indicators",
      severity: "WARN",
      category: "INCOMPLETE",
      title: "Experiences without linked indicator snapshot",
      detail: `${missingSignalSnapshot.length} experience(s) are marked TRADE_AND_LESSON_ONLY.`,
      affectedTickets: missingSignalSnapshot.map((e) => e.trade_ticket),
      affectedMemoryKeys: [],
      epistemicTag: "VERIFIED_FACT",
    });
  }
  if (missingSlTp.length > 0) {
    issues.push({
      issueId: "incomplete:sl_tp",
      severity: "WARN",
      category: "INCOMPLETE",
      title: "Trades missing recorded SL or TP values",
      detail: `${missingSlTp.length} trade experience(s) had null stop_loss or take_profit.`,
      affectedTickets: missingSlTp.map((e) => e.trade_ticket),
      affectedMemoryKeys: [],
      epistemicTag: "VERIFIED_FACT",
    });
  }
  if (unspecifiedSessionRules.length > 0) {
    issues.push({
      issueId: "incomplete:unspecified_session_rules",
      severity: "INFO",
      category: "INCOMPLETE",
      title: "Long-term rules with UNSPECIFIED_SESSION tag",
      detail: `${unspecifiedSessionRules.length} long-term rule(s) do not specify a UTC session tag.`,
      affectedTickets: [],
      affectedMemoryKeys: unspecifiedSessionRules.map((r) => r.memory_key),
      epistemicTag: "VERIFIED_FACT",
    });
  }

  // 2. CONTRADICTORY checks (Same Pair + Side + Strategy producing both WIN and LOSS)
  const tupleGroups = new Map<string, TradeExperienceRecord[]>();
  for (const exp of experiences) {
    const key = `${exp.symbol}|${exp.side}|${exp.strategy_name}`;
    const arr = tupleGroups.get(key) ?? [];
    arr.push(exp);
    tupleGroups.set(key, arr);
  }

  let contradictoryCount = 0;
  for (const [tupleKey, group] of Array.from(tupleGroups.entries())) {
    const wins = group.filter((g) => g.outcome === "WIN");
    const losses = group.filter((g) => g.outcome === "LOSS");
    if (wins.length > 0 && losses.length > 0) {
      contradictoryCount += 1;
      const [sym, side, strat] = tupleKey.split("|");
      issues.push({
        issueId: `contradiction:${sym}:${side}:${strat}`,
        severity: "INFO",
        category: "CONTRADICTORY",
        title: `Mixed historical outcomes for ${sym} ${side} (${strat})`,
        detail: `Recorded ${wins.length} WIN(s) and ${losses.length} LOSS(es) under the same pair/direction/strategy; session or indicator context differs and should not be treated as a single deterministic rule.`,
        affectedTickets: group.map((g) => g.trade_ticket),
        affectedMemoryKeys: [],
        epistemicTag: "UNCERTAIN_HYPOTHESIS",
      });
    }
  }

  // 3. OUTDATED checks (experiences/rules > 72h older than latest recorded trade)
  const closedTimestamps = experiences
    .map((e) => Date.parse(e.closed_at))
    .filter((ms) => Number.isFinite(ms));
  const latestClosedMs =
    closedTimestamps.length > 0 ? Math.max(...closedTimestamps) : Date.now();
  const staleThresholdMs = 72 * 60 * 60 * 1000;
  const staleExperiences = experiences.filter((e) => {
    const ms = Date.parse(e.closed_at);
    return Number.isFinite(ms) && latestClosedMs - ms > staleThresholdMs;
  });
  if (staleExperiences.length > 0) {
    issues.push({
      issueId: "outdated:older_than_72h",
      severity: "INFO",
      category: "OUTDATED",
      title: "Historical observations older than 72h relative to latest trade",
      detail: `${staleExperiences.length} of ${experiences.length} experience(s) are >72h older than the most recent closed trade (${new Date(latestClosedMs).toISOString()}) and may reflect earlier volatility regimes.`,
      affectedTickets: staleExperiences.map((e) => e.trade_ticket),
      affectedMemoryKeys: [],
      epistemicTag: "UNCERTAIN_HYPOTHESIS",
    });
  }

  // 4. UNSUPPORTED checks (orphan rules or missing SHA-256 checksums or unindexed trades)
  const invalidHashExps = experiences.filter(
    (e) => !e.content_sha256 || e.content_sha256.length !== 64
  );
  const orphanRules = longTermRules.filter((r) => {
    const tid = Number(r.evidence?.trade_id);
    return !Number.isFinite(tid) || !expTicketSet.has(tid);
  });
  const unindexedCount = Math.max(0, tradeHistoryTotal - experiences.length);

  if (invalidHashExps.length > 0) {
    issues.push({
      issueId: "unsupported:missing_sha256",
      severity: "WARN",
      category: "UNSUPPORTED",
      title: "Experiences missing 64-char SHA-256 checksum",
      detail: `${invalidHashExps.length} experience(s) lack a verified SHA-256 hash.`,
      affectedTickets: invalidHashExps.map((e) => e.trade_ticket),
      affectedMemoryKeys: [],
      epistemicTag: "VERIFIED_FACT",
    });
  }
  if (orphanRules.length > 0) {
    issues.push({
      issueId: "unsupported:orphan_long_term_rules",
      severity: "WARN",
      category: "UNSUPPORTED",
      title: "Long-term rules without linked trade experience",
      detail: `${orphanRules.length} long-term rule(s) do not reference an indexed trade_ticket.`,
      affectedTickets: [],
      affectedMemoryKeys: orphanRules.map((r) => r.memory_key),
      epistemicTag: "VERIFIED_FACT",
    });
  }
  if (unindexedCount > 0) {
    issues.push({
      issueId: "unsupported:unindexed_trade_history",
      severity: "WARN",
      category: "UNSUPPORTED",
      title: "Closed trades missing from ai_memory_experiences",
      detail: `${unindexedCount} trade_history row(s) are not yet indexed in ai_memory_experiences.`,
      affectedTickets: [],
      affectedMemoryKeys: [],
      epistemicTag: "VERIFIED_FACT",
    });
  }

  const ltByTradeId = new Map<number, LongTermMemoryRecord>();
  for (const rule of longTermRules) {
    const tid = Number(rule.evidence?.trade_id);
    if (Number.isFinite(tid) && tid > 0) {
      ltByTradeId.set(tid, rule);
    }
  }

  const hasLessonLink = (e: TradeExperienceRecord) =>
    Boolean(
      (typeof e.observations?.lesson_id === "string" && e.observations.lesson_id.trim() !== "") ||
        (typeof e.observations?.lesson_signature === "string" &&
          e.observations.lesson_signature.trim() !== "") ||
        ltByTradeId.has(e.trade_ticket)
    );

  const signalCoveredCount = experiences.filter(
    (e) =>
      e.trade_ticket > 0 &&
      Boolean(e.id) &&
      e.content_sha256.length === 64 &&
      Boolean(e.market_conditions?.signal_id)
  ).length;

  const lessonTraceableCount = experiences.filter(
    (e) =>
      e.trade_ticket > 0 &&
      Boolean(e.id) &&
      e.content_sha256.length === 64 &&
      hasLessonLink(e)
  ).length;

  const traceableCount = experiences.filter(
    (e) =>
      e.trade_ticket > 0 &&
      Boolean(e.id) &&
      e.content_sha256.length === 64 &&
      (Boolean(e.market_conditions?.signal_id) || hasLessonLink(e))
  ).length;

  const traceabilityCoveragePct =
    experiences.length > 0
      ? Number(((traceableCount / experiences.length) * 100).toFixed(1))
      : 0;
  const signalCoveragePct =
    experiences.length > 0
      ? Number(((signalCoveredCount / experiences.length) * 100).toFixed(1))
      : 0;
  const lessonTraceabilityPct =
    experiences.length > 0
      ? Number(((lessonTraceableCount / experiences.length) * 100).toFixed(1))
      : 0;

  return {
    totalCheckedExperiences: experiences.length,
    totalCheckedLongTermRules: longTermRules.length,
    incompleteCount:
      missingReasoning.length +
      missingSignalSnapshot.length +
      missingSlTp.length +
      unspecifiedSessionRules.length,
    contradictoryCount,
    outdatedCount: staleExperiences.length,
    unsupportedCount: invalidHashExps.length + orphanRules.length + unindexedCount,
    traceabilityCoveragePct,
    signalCoveragePct,
    lessonTraceabilityPct,
    issues,
  };
}

export async function runMemoryAiResearch(
  query: MemoryAiResearchQuery = {},
  injectedInputs?: {
    health: MemoryHealthReport;
    corpus: MemoryRetrievalResult;
  }
): Promise<MemoryAiResearchReport> {
  const startedAt = Date.now();

  const [health, corpus] = injectedInputs
    ? [injectedInputs.health, injectedInputs.corpus]
    : await Promise.all([
        getMemoryHealthReport(),
        retrieveRelevantMemories({ limit: 200 }),
      ]);

  const allExperiences = corpus.experiences;
  const allLongTermRules = corpus.longTermRules;
  const shortTermCheckpoints = corpus.shortTermContext;

  const ltByTradeId = new Map<number, LongTermMemoryRecord>();
  for (const rule of allLongTermRules) {
    const tid = Number(rule.evidence?.trade_id);
    if (Number.isFinite(tid) && tid > 0) {
      ltByTradeId.set(tid, rule);
    }
  }

  const normalizedSymbol =
    query.symbol && query.symbol !== "ALL" ? query.symbol.trim().toUpperCase() : undefined;
  const normalizedSide =
    query.side === "BUY" || query.side === "SELL" ? query.side : undefined;
  const normalizedOutcome =
    query.outcome === "WIN" || query.outcome === "LOSS" || query.outcome === "BREAKEVEN"
      ? query.outcome
      : undefined;
  const normalizedSession =
    query.sessionTag && query.sessionTag !== "ALL"
      ? query.sessionTag.trim().toUpperCase()
      : undefined;
  const normalizedStrategy =
    query.strategyName && query.strategyName !== "ALL"
      ? query.strategyName.trim()
      : undefined;
  const limit = Math.min(100, Math.max(1, Number(query.limit ?? 25)));

  const filteredExperiences = allExperiences
    .filter((exp) => {
      if (normalizedSymbol && exp.symbol !== normalizedSymbol) return false;
      if (normalizedSide && exp.side !== normalizedSide) return false;
      if (normalizedOutcome && exp.outcome !== normalizedOutcome) return false;
      if (normalizedSession && exp.session_tag !== normalizedSession) return false;
      if (normalizedStrategy && exp.strategy_name !== normalizedStrategy) return false;
      return true;
    })
    .slice(0, limit);

  const episodicMemories = filteredExperiences.map((exp) =>
    buildEpisodicItem(exp, ltByTradeId)
  );
  const semanticClusters = buildSemanticClusters(allExperiences, allLongTermRules);

  const focusTicketNum =
    query.focusTicket && Number.isFinite(Number(query.focusTicket))
      ? Number(query.focusTicket)
      : null;
  const anchorExp =
    (focusTicketNum
      ? allExperiences.find((e) => e.trade_ticket === focusTicketNum)
      : null) ??
    filteredExperiences[0] ??
    allExperiences[0] ??
    null;

  const associativeMatches = buildAssociativeMatches(
    anchorExp,
    allExperiences,
    ltByTradeId
  );

  const qualityAudit = buildQualityAudit(
    allExperiences,
    allLongTermRules,
    health.counts.tradeHistoryTotal
  );

  const appliedFilters: string[] = [];
  if (normalizedSymbol) appliedFilters.push(`symbol=${normalizedSymbol}`);
  if (normalizedSide) appliedFilters.push(`side=${normalizedSide}`);
  if (normalizedOutcome) appliedFilters.push(`outcome=${normalizedOutcome}`);
  if (normalizedSession) appliedFilters.push(`session=${normalizedSession}`);
  if (normalizedStrategy) appliedFilters.push(`strategy=${normalizedStrategy}`);
  if (focusTicketNum) appliedFilters.push(`focusTicket=#${focusTicketNum}`);

  const verifiedFactsCount = episodicMemories.length;
  const aiInterpretationsCount = episodicMemories.filter(
    (m) => m.recordedInterpretation !== null
  ).length;
  const uncertainHypothesesCount =
    associativeMatches.matches.length +
    qualityAudit.issues.filter((i) => i.epistemicTag === "UNCERTAIN_HYPOTHESIS").length;

  return {
    generatedAt: new Date().toISOString(),
    retrievalLatencyMs: Math.max(1, Date.now() - startedAt),
    mode: "READ_ONLY_RESEARCH",
    demoModeLocked: health.demoModeLocked,
    databaseConnected: health.databaseConnected,
    query: {
      symbol: normalizedSymbol,
      side: normalizedSide,
      outcome: normalizedOutcome,
      sessionTag: normalizedSession,
      strategyName: normalizedStrategy,
      focusTicket: focusTicketNum ?? undefined,
      limit,
    },
    episodicMemories,
    semanticClusters,
    workingMemory: {
      shortTermCheckpoints,
      activeContextSummary:
        `Read-only Memory AI session active over ${allExperiences.length} historical demo experiences ` +
        `and ${allLongTermRules.length} active long-term rules (${appliedFilters.length > 0 ? appliedFilters.join(", ") : "no filter — full corpus"}).`,
      focusTicket: anchorExp ? anchorExp.trade_ticket : null,
      appliedFilters,
    },
    associativeMatches,
    qualityAudit,
    reliabilitySummary: {
      verifiedFactsCount,
      aiInterpretationsCount,
      uncertainHypothesesCount,
      policyNote:
        "VERIFIED_FACT reflects raw broker-synced prices/outcomes/indicators; AI_INTERPRETATION reflects stored post-mortem narratives; UNCERTAIN_HYPOTHESIS reflects associative similarity or regime variance and never guarantees future trading accuracy.",
    },
  };
}
