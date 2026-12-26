"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Lock,
  ShieldCheck,
  KeyRound,
  Eye,
  EyeOff,
  AlertTriangle,
  Fingerprint,
  Cpu,
} from "lucide-react";

interface OwnerLockGateProps {
  showPreviewHint: boolean;
  onUnlocked: () => void;
}

export default function OwnerLockGate({ showPreviewHint, onUnlocked }: OwnerLockGateProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fillPreviewDefaults = () => {
    setEmail("pedr1234867@gmail.com");
    setPassword("MasterWorker#2026");
    setPin("246810");
    setError(null);
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password, pin: pin.trim() }),
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unauthorized access denied.");
        return;
      }

      onUnlocked();
      router.refresh();
    } catch {
      setError("Connection timeout or network error verifying Owner Vault signature. Please retry.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#05070B] flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden">
      {/* Subtle radial security grid aura */}
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% 15%, rgba(245, 158, 11, 0.14), transparent 55%), radial-gradient(circle at 80% 85%, rgba(16, 185, 129, 0.09), transparent 45%)",
        }}
      />

      <div className="w-full max-w-md relative z-10">
        {/* Top Security Banner */}
        <div className="flex items-center justify-center gap-2 mb-6">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tracking-wider uppercase bg-amber-500/10 text-amber-300 border border-amber-500/30">
            <Lock className="w-3.5 h-3.5" />
            100% Private Owner-Only Vault
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tracking-wider uppercase bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
            <ShieldCheck className="w-3.5 h-3.5" />
            Exness Demo Locked
          </span>
        </div>

        {/* Main Locked Vault Card */}
        <div className="bg-[#0B0F17]/95 backdrop-blur-xl border border-slate-800/90 rounded-2xl p-6 sm:p-8 shadow-2xl shadow-black/70">
          <div className="flex items-center gap-3.5 mb-6">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400/20 to-amber-600/10 border border-amber-400/30 flex items-center justify-center text-amber-300 shrink-0">
              <Cpu className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                Personal Master AI Worker
              </h1>
              <p className="text-xs text-slate-400">
                24/7 Exness MT5 Trading Brain · Restricted Terminal
              </p>
            </div>
          </div>

          <div className="mb-6 p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-slate-300 leading-relaxed">
            <p className="font-medium text-slate-200 mb-1 flex items-center gap-1.5">
              <Fingerprint className="w-4 h-4 text-amber-400 shrink-0" />
              Zero Public Access Policy
            </p>
            This terminal is locked exclusively to its private owner. All Supabase service keys,
            webhook secrets, and Exness MT5 credentials remain strictly encrypted server-side.
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 uppercase tracking-wider mb-1.5">
                Private Owner Email
              </label>
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pedr1234867@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#06090F] border border-slate-800 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-amber-400/70 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 uppercase tracking-wider mb-1.5">
                Owner Master Password
              </label>
              <div className="relative">
                <input
                  type={showPass ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••••••"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#06090F] border border-slate-800 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-amber-400/70 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                  aria-label="Toggle password visibility"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 uppercase tracking-wider mb-1.5">
                6-Digit Hardware / Master PIN
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-amber-400/80 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  maxLength={12}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#06090F] border border-slate-800 text-sm font-mono tracking-[0.35em] text-amber-300 placeholder-slate-600 focus:outline-none focus:border-amber-400/70 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-3 px-4 rounded-xl font-semibold text-sm bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 hover:from-amber-300 hover:to-amber-400 disabled:opacity-50 transition shadow-lg shadow-amber-500/15 flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              {loading ? "Verifying Owner Signature & PIN..." : "Unlock Private Command Center"}
            </button>
          </form>

          {showPreviewHint && (
            <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between gap-2 text-xs text-slate-400">
              <span>Sandbox Preview Owner Key Ready:</span>
              <button
                type="button"
                onClick={fillPreviewDefaults}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-medium transition"
              >
                Auto-Fill Owner Login + PIN
              </button>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-slate-600 mt-5">
          Protected by HMAC-SHA256 HttpOnly Session · AES-256-GCM Server Keyring · MT5 ACCOUNT_TRADE_MODE_DEMO Lock
        </p>
      </div>
    </div>
  );
}
