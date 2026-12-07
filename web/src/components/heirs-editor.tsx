"use client";

import { useEffect, useState } from "react";
import type { Address } from "viem";
import { SITE } from "@/config/site";
import { short } from "@/lib/format";
import { pctText, useWalletInput } from "@/lib/wills";

export type HeirRow = { key: number; text: string; pct: string };
type Found = { address?: Address; looking: boolean; unknown: boolean };

let nextKey = 1;
export const newRow = (text = "", pct = ""): HeirRow => ({ key: nextKey++, text, pct });

/** Rows split evenly: shares in basis points that add up to 10000, as percent text. */
function even(rows: HeirRow[]): HeirRow[] {
  const n = rows.length;
  const each = Math.floor(10_000 / n);
  return rows.map((r, i) => ({ ...r, pct: String((each + (i === 0 ? 10_000 - each * n : 0)) / 100) }));
}

const toBps = (pct: string) => {
  const v = Number(pct);
  return Number.isFinite(v) && v > 0 ? Math.round(v * 100) : 0;
};

/** The heirs as the contract takes them, or why they can't be used yet. */
export type Heirs = { heirs: Address[]; shares: number[]; problem: string | null };

/** Heirs and their shares: wallets as 0x… or name.ely, shares in percent that must add up to 100. */
export function HeirsEditor({ rows, setRows, owner, onChange }: { rows: HeirRow[]; setRows: (r: HeirRow[]) => void; owner?: Address; onChange: (h: Heirs) => void }) {
  const [found, setFound] = useState<Record<number, Found>>({});
  const total = rows.reduce((s, r) => s + toBps(r.pct), 0);

  useEffect(() => {
    const heirs: Address[] = [];
    const shares: number[] = [];
    let problem: string | null = null;
    for (const r of rows) {
      const f = found[r.key];
      if (!r.text.trim()) problem ??= "Enter each heir's wallet or name.ely.";
      else if (!f || f.looking) problem ??= "Looking up names…";
      else if (!f.address) problem ??= `"${r.text.trim()}" isn't a wallet or a registered name.ely.`;
      else if (owner && f.address.toLowerCase() === owner.toLowerCase()) problem ??= "Your own wallet can't be an heir: name a different one (a backup wallet works).";
      else if (heirs.some((h) => h.toLowerCase() === f.address!.toLowerCase())) problem ??= `${short(f.address)} is listed twice.`;
      if (f?.address) heirs.push(f.address);
      const bps = toBps(r.pct);
      if (!bps) problem ??= "Give every heir a share above zero.";
      shares.push(bps);
    }
    if (!rows.length) problem = "Name at least one heir.";
    else if (total !== 10_000) problem ??= `The shares add up to ${pctText(total)}; they need to add up to 100%.`;
    onChange({ heirs, shares, problem });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, found, owner, total]);

  const set = (key: number, patch: Partial<HeirRow>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <span className="label">Heirs and their shares</span>
        <span className={`num text-[11.5px] ${total === 10_000 ? "text-sea" : "text-amber"}`}>total {pctText(total)}</span>
      </div>
      {rows.map((r, i) => (
        <Row
          key={r.key}
          row={r}
          n={i + 1}
          onText={(text) => set(r.key, { text })}
          onPct={(pct) => set(r.key, { pct: pct.replace(/[^0-9.]/g, "") })}
          onRemove={rows.length > 1 ? () => setRows(rows.filter((x) => x.key !== r.key)) : undefined}
          onFound={(f) => setFound((m) => (m[r.key]?.address === f.address && m[r.key]?.looking === f.looking ? m : { ...m, [r.key]: f }))}
        />
      ))}
      <div className="flex flex-wrap gap-2">
        {rows.length < SITE.will.maxHeirs && (
          <button type="button" onClick={() => setRows(even([...rows, newRow()]))} className="chip cursor-pointer text-muted hover:text-soft">
            + Add an heir
          </button>
        )}
        {rows.length > 1 && (
          <button type="button" onClick={() => setRows(even(rows))} className="chip cursor-pointer text-muted hover:text-soft">
            Split evenly
          </button>
        )}
      </div>
    </div>
  );
}

function Row({ row, n, onText, onPct, onRemove, onFound }: { row: HeirRow; n: number; onText: (s: string) => void; onPct: (s: string) => void; onRemove?: () => void; onFound: (f: Found) => void }) {
  const f = useWalletInput(row.text);
  useEffect(() => onFound(f), [f.address, f.looking, f.unknown]); // eslint-disable-line react-hooks/exhaustive-deps
  const isName = /\.ely$/i.test(row.text.trim());
  return (
    <div className="border border-line bg-panel-2 p-2">
      <div className="flex gap-2">
        <input
          value={row.text}
          onChange={(e) => onText(e.target.value.trim())}
          placeholder={`Heir ${n}: 0x… or name.ely`}
          aria-label={`heir ${n}`}
          spellCheck={false}
          className="num h-10 min-w-0 flex-1 border border-line bg-panel px-2.5 text-[12.5px] outline-none focus:border-gold/60"
        />
        <div className="flex h-10 w-[92px] flex-none items-center border border-line bg-panel focus-within:border-gold/60">
          <input
            value={row.pct}
            onChange={(e) => onPct(e.target.value)}
            inputMode="decimal"
            aria-label={`share ${n}`}
            className="num h-full w-full min-w-0 bg-transparent pl-2.5 text-right text-[12.5px] outline-none"
          />
          <span className="num px-2 text-[12px] text-muted">%</span>
        </div>
        {onRemove && (
          <button type="button" onClick={onRemove} aria-label={`remove heir ${n}`} className="btn h-10 w-10 flex-none !px-0 text-muted">
            ×
          </button>
        )}
      </div>
      {row.text && (
        <p className="num mt-1 px-0.5 text-[11px]">
          {f.looking ? (
            <span className="text-muted">Looking up…</span>
          ) : f.address ? (
            isName ? <span className="text-sea">{short(f.address)}</span> : null
          ) : (
            <span className="text-amber">Not a wallet or a registered name.ely</span>
          )}
        </p>
      )}
    </div>
  );
}
