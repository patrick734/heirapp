"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatEther, parseEther, parseEventLogs } from "viem";
import { useAccount, useBalance } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { heirAbi } from "@/lib/abis";
import { heir } from "@/lib/coins";
import { DAY, labelBytes } from "@/lib/wills";
import { HeirsEditor, newRow, type HeirRow, type Heirs } from "./heirs-editor";
import { Note, chip, useSend } from "./send";

/** A period picker: quick picks in days, or any number of days the contract allows. */
export function PeriodPicker({ days, setDays }: { days: string; setDays: (d: string) => void }) {
  const n = Number(days);
  const ok = Number.isInteger(n) && n >= SITE.will.minDays && n <= SITE.will.maxDays;
  return (
    <div className="space-y-1.5">
      <span className="label block">Check-in period</span>
      <div className="flex flex-wrap items-center gap-2">
        {SITE.will.periods.map((d) => (
          <button key={d} type="button" onClick={() => setDays(String(d))} className={chip(n === d)}>
            {d === 365 ? "1 year" : `${d} days`}
          </button>
        ))}
        <span className="flex h-6 items-center border border-line-2 focus-within:border-gold/60">
          <input
            value={days}
            onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 3))}
            inputMode="numeric"
            aria-label="days"
            className="num h-full w-12 bg-transparent px-1.5 text-right text-[11.5px] outline-none"
          />
          <span className="num pr-2 text-[10.5px] uppercase tracking-[0.1em] text-muted">days</span>
        </span>
      </div>
      <p className={`text-[12px] ${ok ? "text-muted" : "text-amber"}`}>
        {ok
          ? `If you don't check in for ${n} days, your heirs can claim. Any change you make counts as a check-in.`
          : `Pick ${SITE.will.minDays} to ${SITE.will.maxDays} days.`}
      </p>
    </div>
  );
}

/** Make a will: a name, heirs and shares, a check-in period, and HYPE to put in now (optional). */
export function WillForm() {
  const router = useRouter();
  const { address } = useAccount();
  const bal = useBalance({ address, chainId: ELYSIUM.id, query: { enabled: !!address } }).data?.value;
  const [label, setLabel] = useState("");
  const [rows, setRows] = useState<HeirRow[]>(() => [newRow("", "100")]);
  const [heirs, setHeirs] = useState<Heirs>({ heirs: [], shares: [], problem: "Name at least one heir." });
  const [days, setDays] = useState(String(SITE.will.defaultPeriod));
  const [hype, setHype] = useState("");
  const { busy, msg, run } = useSend();

  let value = 0n;
  let hypeBad = false;
  try {
    value = hype ? parseEther(hype) : 0n;
  } catch {
    hypeBad = true;
  }
  const n = Number(days);
  const periodOk = Number.isInteger(n) && n >= SITE.will.minDays && n <= SITE.will.maxDays;
  const labelOk = labelBytes(label) <= 40;
  const tooMuch = bal != null && value > bal;
  const problem = !IS_LIVE
    ? "Heir isn't live yet."
    : heirs.problem ?? (!periodOk ? "Pick a check-in period." : !labelOk ? "The name is too long." : hypeBad ? "Enter the HYPE as a number." : tooMuch ? "That's more HYPE than your wallet has." : null);

  const make = () =>
    run(
      (w) => w({ ...heir, functionName: "create", args: [heirs.heirs, heirs.shares, n * DAY, label.trim()], value }),
      "Your will is made. Opening it…",
    ).then((r) => {
      if (!r) return;
      const ev = parseEventLogs({ abi: heirAbi, logs: r.logs, eventName: "Created" })[0];
      if (ev) router.push(`/will/${ev.args.id}`);
    });

  return (
    <div className="space-y-4">
      <div>
        <span className="label block">Name (optional, public)</span>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="e.g. Family, Backup wallet, Team treasury"
          aria-label="name"
          className="mt-1.5 h-10 w-full border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60"
        />
        {!labelOk && <p className="mt-1 text-[12px] text-amber">40 characters at most.</p>}
      </div>
      <HeirsEditor rows={rows} setRows={setRows} owner={address} onChange={setHeirs} />
      <PeriodPicker days={days} setDays={setDays} />
      <div>
        <div className="flex items-baseline justify-between">
          <span className="label">HYPE to put in now (optional)</span>
          {bal != null && (
            <button type="button" onClick={() => setHype(formatEther(bal > parseEther("0.01") ? bal - parseEther("0.01") : 0n))} className="num text-[11px] text-muted hover:text-soft">
              wallet {Number(formatEther(bal)).toLocaleString("en-US", { maximumFractionDigits: 4 })}
            </button>
          )}
        </div>
        <div className="mt-1.5 flex h-10 items-center border border-line bg-panel-2 focus-within:border-gold/60">
          <input
            value={hype}
            onChange={(e) => setHype(e.target.value.replace(/[^0-9.]/g, ""))}
            inputMode="decimal"
            placeholder="0"
            aria-label="hype"
            className="num h-full min-w-0 flex-1 bg-transparent px-3 text-[13.5px] outline-none"
          />
          <span className="num px-3 text-[12px] text-muted">HYPE</span>
        </div>
        <p className="mt-1 text-[12px] text-muted">You can add HYPE and coins any time on the will&apos;s page, and take them out until it&apos;s opened.</p>
      </div>
      <button type="button" onClick={() => void make()} disabled={!!problem || !!busy} className="btn btn-gold h-11 w-full">
        {busy ?? "Make the will"}
      </button>
      {problem && !busy && <p className="text-[12px] text-muted">{problem}</p>}
      <Note msg={msg} />
    </div>
  );
}
