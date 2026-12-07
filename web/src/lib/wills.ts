"use client";

import { useReadContract, useReadContracts } from "wagmi";
import type { Address } from "viem";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { elyResolverAbi } from "./abis";
import { heir, ZERO } from "./coins";

export const HYPE = ZERO;
export const DAY = 86_400;

export type Will = {
  id: bigint;
  owner: Address;
  createdAt: number;
  lastSeen: number;
  openedAt: number;
  period: number;
  feeBps: number;
  closed: boolean;
  label: string;
  heirs: readonly Address[];
  shares: readonly number[];
  assets: readonly Address[];
  amounts: readonly bigint[];
};

type Raw = {
  id: bigint;
  will: { owner: Address; createdAt: number; lastSeen: number; openedAt: number; period: number; feeBps: number; closed: boolean; label: string };
  heirs: readonly Address[];
  shares: readonly number[];
  assets: readonly Address[];
  amounts: readonly bigint[];
};

export const toWill = (r: Raw): Will => ({
  id: r.id,
  owner: r.will.owner,
  createdAt: Number(r.will.createdAt),
  lastSeen: Number(r.will.lastSeen),
  openedAt: Number(r.will.openedAt),
  period: Number(r.will.period),
  feeBps: Number(r.will.feeBps),
  closed: r.will.closed,
  label: r.will.label,
  heirs: r.heirs,
  shares: r.shares.map(Number),
  assets: r.assets,
  amounts: r.amounts,
});

/** live: checked in recently · soon: check in soon · due: heirs can claim (the owner can still check in until one does) · open: heirs are claiming · closed. */
export type Phase = "live" | "soon" | "due" | "open" | "closed";

export const dueAt = (w: Will) => w.lastSeen + w.period;

export function phase(w: Will, now: number): Phase {
  if (w.closed) return "closed";
  if (w.openedAt) return "open";
  if (now >= dueAt(w)) return "due";
  if (dueAt(w) - now <= Math.max(7 * DAY, w.period * SITE.will.warnShare)) return "soon";
  return "live";
}

export const PHASE: Record<Phase, { text: string; tone: string }> = {
  live: { text: "Checked in", tone: "border-sea/50 text-sea" },
  soon: { text: "Check in soon", tone: "border-amber/60 text-amber" },
  due: { text: "Due: heirs can claim", tone: "border-red/60 text-red" },
  open: { text: "Open: heirs claiming", tone: "border-gold/60 text-gold" },
  closed: { text: "Closed", tone: "text-muted" },
};

/** Whether the owner can still change it (and check in). */
export const editable = (w: Will) => !w.closed && !w.openedAt;

export const pctText = (bps: number) => `${(bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;

export function daysText(seconds: number) {
  const d = seconds / DAY;
  if (d >= 365 && d % 365 === 0) return d === 365 ? "1 year" : `${d / 365} years`;
  return `${Math.round(d)} days`;
}

/** Wills by id, refreshed every 15 seconds. */
export function useWills(ids: readonly bigint[]) {
  const q = useReadContract({
    ...heir,
    functionName: "getWills",
    args: [ids],
    query: { enabled: IS_LIVE && ids.length > 0, refetchInterval: 15_000 },
  });
  const list = ((q.data as readonly Raw[] | undefined) ?? []).map(toWill);
  return { list, loading: q.isLoading && ids.length > 0 };
}

/** The ids of the wills a wallet made, and the ones that name it as an heir. */
export function useMyIds(wallet?: Address) {
  const q = useReadContracts({
    contracts: [
      { ...heir, functionName: "willsOf", args: [wallet ?? ZERO] },
      { ...heir, functionName: "heirOf", args: [wallet ?? ZERO] },
    ],
    query: { enabled: IS_LIVE && !!wallet, refetchInterval: 15_000 },
  });
  const made = ((q.data?.[0]?.result as readonly bigint[] | undefined) ?? []).slice().reverse();
  const named = ((q.data?.[1]?.result as readonly bigint[] | undefined) ?? []).slice().reverse();
  return { made, named, loading: q.isLoading };
}

/** A wallet typed as 0x… or as name.ely (looked up on ElyNames). */
export function useWalletInput(text: string): { address?: Address; looking: boolean; unknown: boolean } {
  const t = text.trim();
  const hex = /^0x[0-9a-fA-F]{40}$/.test(t) ? (t as Address) : undefined;
  const label = !hex && /^[a-z0-9-]+\.ely$/i.test(t) ? t.slice(0, -4).toLowerCase() : undefined;
  const q = useReadContract({
    address: SITE.elyNames.resolver,
    abi: elyResolverAbi,
    functionName: "resolve",
    args: [label ?? ""],
    chainId: ELYSIUM.id,
    query: { enabled: !!label, staleTime: 60_000 },
  });
  const resolved = q.data as Address | undefined;
  if (hex) return { address: hex, looking: false, unknown: false };
  if (!label) return { looking: false, unknown: !!t };
  if (q.isLoading) return { looking: true, unknown: false };
  return resolved && resolved !== ZERO ? { address: resolved, looking: false, unknown: false } : { looking: false, unknown: true };
}

/** Byte length of a label as the contract counts it. */
export const labelBytes = (s: string) => new TextEncoder().encode(s).length;
