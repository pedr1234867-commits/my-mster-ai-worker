/**
 * Unified Stability, Caching, Circuit-Breaker & Reconnection Engine.
 *
 * Designed to protect low-IO databases (Supabase Nano/Free) and keep UI/APIs
 * responsive without freezing, zeroing balances, or losing history:
 * - Single-flight in-flight deduplication (eliminates concurrent identical DB storms)
 * - Short-lived TTL cache with stale-while-revalidate & last-known-good (LKG) preservation
 * - Exponential backoff with jitter for idempotent GET/HEAD retries
 * - Half-open circuit breaker for automatic recovery once database connectivity returns
 * - Per-module fault isolation (`runIsolatedModule`) so one failed AI module never crashes others
 */

export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerSnapshot {
  name: string;
  state: CircuitState;
  consecutiveFailures: number;
  openUntilMs: number;
  cooldownMs: number;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastError: string | null;
  totalSuccesses: number;
  totalFailures: number;
  totalShortCircuited: number;
}

interface CacheEntry<T> {
  value: T;
  storedAtMs: number;
  expiresAtMs: number;
}

interface ResilienceRegistry {
  cache: Map<string, CacheEntry<unknown>>;
  lkg: Map<string, { value: unknown; syncedAt: string }>;
  inFlight: Map<string, Promise<unknown>>;
  breakers: Map<string, CircuitBreakerSnapshot>;
}

declare global {
  // eslint-disable-next-line no-var
  var __EXNESS_RESILIENCE_REGISTRY__: ResilienceRegistry | undefined;
}

function getRegistry(): ResilienceRegistry {
  if (!globalThis.__EXNESS_RESILIENCE_REGISTRY__) {
    globalThis.__EXNESS_RESILIENCE_REGISTRY__ = {
      cache: new Map(),
      lkg: new Map(),
      inFlight: new Map(),
      breakers: new Map(),
    };
  }
  return globalThis.__EXNESS_RESILIENCE_REGISTRY__;
}

export function resetResilienceRegistryForTests(): void {
  const reg = getRegistry();
  reg.cache.clear();
  reg.lkg.clear();
  reg.inFlight.clear();
  reg.breakers.clear();
}

export function getCircuitBreaker(name: string): CircuitBreakerSnapshot {
  const reg = getRegistry();
  let b = reg.breakers.get(name);
  if (!b) {
    b = {
      name,
      state: "CLOSED",
      consecutiveFailures: 0,
      openUntilMs: 0,
      cooldownMs: 0,
      lastSuccessAt: null,
      lastFailureAt: null,
      lastError: null,
      totalSuccesses: 0,
      totalFailures: 0,
      totalShortCircuited: 0,
    };
    reg.breakers.set(name, b);
  }
  if (b.state === "OPEN" && Date.now() >= b.openUntilMs) {
    b.state = "HALF_OPEN";
  }
  return b;
}

export function canAttemptCircuit(name: string, nowMs: number = Date.now()): boolean {
  const b = getCircuitBreaker(name);
  if (b.state === "CLOSED") return true;
  if (b.state === "OPEN") {
    if (nowMs >= b.openUntilMs) {
      b.state = "HALF_OPEN";
      return true;
    }
    b.totalShortCircuited += 1;
    return false;
  }
  // HALF_OPEN allows probe attempt
  return true;
}

export function recordCircuitSuccess(name: string, nowMs: number = Date.now()): void {
  const b = getCircuitBreaker(name);
  b.state = "CLOSED";
  b.consecutiveFailures = 0;
  b.openUntilMs = 0;
  b.cooldownMs = 0;
  b.lastSuccessAt = new Date(nowMs).toISOString();
  b.lastError = null;
  b.totalSuccesses += 1;
}

export function recordCircuitFailure(
  name: string,
  errorMessage: string,
  options: { failureThreshold?: number; baseCooldownMs?: number; maxCooldownMs?: number } = {},
  nowMs: number = Date.now()
): void {
  const threshold = options.failureThreshold ?? 3;
  const baseCooldownMs = options.baseCooldownMs ?? 12_000;
  const maxCooldownMs = options.maxCooldownMs ?? 60_000;

  const b = getCircuitBreaker(name);
  b.consecutiveFailures += 1;
  b.lastFailureAt = new Date(nowMs).toISOString();
  b.lastError = errorMessage;
  b.totalFailures += 1;

  if (b.state === "HALF_OPEN" || b.consecutiveFailures >= threshold) {
    const exponent = Math.max(0, b.consecutiveFailures - threshold);
    const cooldown = Math.min(maxCooldownMs, baseCooldownMs * Math.pow(2, exponent));
    b.state = "OPEN";
    b.cooldownMs = cooldown;
    b.openUntilMs = nowMs + cooldown;
  }
}

export async function dedupeInFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const reg = getRegistry();
  const existing = reg.inFlight.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }
  const promise = (async () => {
    try {
      return await fn();
    } finally {
      reg.inFlight.delete(key);
    }
  })();
  reg.inFlight.set(key, promise);
  return promise;
}

export function getCachedValue<T>(key: string, nowMs: number = Date.now()): T | null {
  const reg = getRegistry();
  const entry = reg.cache.get(key);
  if (!entry) return null;
  if (nowMs > entry.expiresAtMs) {
    reg.cache.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setCachedValue<T>(
  key: string,
  value: T,
  ttlMs: number,
  nowMs: number = Date.now()
): void {
  const reg = getRegistry();
  reg.cache.set(key, {
    value,
    storedAtMs: nowMs,
    expiresAtMs: nowMs + Math.max(0, ttlMs),
  });
}

export function setLastKnownGood<T>(key: string, value: T, syncedAt?: string): void {
  const reg = getRegistry();
  reg.lkg.set(key, {
    value,
    syncedAt: syncedAt || new Date().toISOString(),
  });
}

export function getLastKnownGood<T>(
  key: string
): { value: T; syncedAt: string } | null {
  const reg = getRegistry();
  const hit = reg.lkg.get(key);
  return hit ? { value: hit.value as T, syncedAt: hit.syncedAt } : null;
}

export function invalidateCachePrefixes(prefixes: string[]): void {
  const reg = getRegistry();
  for (const key of Array.from(reg.cache.keys())) {
    if (prefixes.some((p) => key.startsWith(p))) {
      reg.cache.delete(key);
    }
  }
}

export interface ResilientReadOptions<T> {
  key: string;
  ttlMs: number;
  lkgKey?: string;
  breakerName?: string;
  timeoutMs?: number;
  isHealthyResult?: (value: T) => boolean;
  onStaleFallback?: (
    lkg: { value: T; syncedAt: string } | null,
    reason: string,
    breaker: CircuitBreakerSnapshot
  ) => T;
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutLabel: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${timeoutLabel}_TIMEOUT_${timeoutMs}MS`)),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Executes a cached, single-flight deduplicated read with timeout, circuit-breaker
 * protection, and Last-Known-Good (LKG) stale fallback.
 */
export async function resilientCachedRead<T>(
  options: ResilientReadOptions<T>,
  fetcher: () => Promise<T>
): Promise<T> {
  const {
    key,
    ttlMs,
    lkgKey = key,
    breakerName = "supabase_read",
    timeoutMs = 7500,
    isHealthyResult = () => true,
    onStaleFallback,
  } = options;

  const cached = getCachedValue<T>(key);
  if (cached !== null) {
    return cached;
  }

  return dedupeInFlight<T>(`inflight:${key}`, async () => {
    const doubleCheck = getCachedValue<T>(key);
    if (doubleCheck !== null) return doubleCheck;

    const breaker = getCircuitBreaker(breakerName);
    if (!canAttemptCircuit(breakerName)) {
      const lkg = getLastKnownGood<T>(lkgKey);
      if (onStaleFallback) {
        return onStaleFallback(
          lkg,
          `Circuit breaker OPEN (${breaker.lastError || "transient DB error"}) — auto-retrying shortly`,
          breaker
        );
      }
      if (lkg) return lkg.value;
    }

    try {
      const fresh = await withTimeout(fetcher(), timeoutMs, key);
      if (isHealthyResult(fresh)) {
        recordCircuitSuccess(breakerName);
        setCachedValue(key, fresh, ttlMs);
        setLastKnownGood(lkgKey, fresh);
        return fresh;
      }

      const lkg = getLastKnownGood<T>(lkgKey);
      recordCircuitFailure(breakerName, "Unhealthy/disconnected result");
      if (onStaleFallback) {
        return onStaleFallback(
          lkg,
          "Database connection degraded or timed out",
          getCircuitBreaker(breakerName)
        );
      }
      return lkg ? lkg.value : fresh;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      recordCircuitFailure(breakerName, msg);
      const lkg = getLastKnownGood<T>(lkgKey);
      if (onStaleFallback) {
        return onStaleFallback(lkg, msg, getCircuitBreaker(breakerName));
      }
      if (lkg) return lkg.value;
      throw err;
    }
  });
}

export interface RetryBackoffOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  shouldRetry?: (err: unknown, attempt: number) => boolean;
}

export async function retryWithExponentialBackoff<T>(
  fn: (attempt: number) => Promise<T>,
  options: RetryBackoffOptions = {}
): Promise<T> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const baseDelayMs = Math.max(10, options.baseDelayMs ?? 200);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 2500);
  const shouldRetry = options.shouldRetry ?? (() => true);

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts || !shouldRetry(err, attempt)) {
        throw err;
      }
      const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
      const jitter = Math.floor(Math.random() * Math.max(15, Math.floor(exp * 0.25)));
      await new Promise((resolve) => setTimeout(resolve, exp + jitter));
    }
  }
  throw lastError;
}

/**
 * Isolates an individual AI module so a timeout or exception inside one module
 * never freezes or crashes sibling modules.
 */
export async function runIsolatedModule<T>(
  moduleName: string,
  timeoutMs: number,
  fn: () => Promise<T>,
  fallbackValue: T
): Promise<{ ok: boolean; value: T; error: string | null }> {
  try {
    const value = await withTimeout(fn(), timeoutMs, moduleName);
    return { ok: true, value, error: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, value: fallbackValue, error: msg };
  }
}
