"use client";

import { SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { Section } from "./ui";

/** What the contracts guarantee, and every address worth checking. */
export function Contracts({ index }: { index: string }) {
  const a = SITE.addresses;
  const rows: [string, string][] = [
    ["Heir", a.heir],
    ["Fee vault", a.feeVault],
    ["$" + SITE.brand.ticker + " token", a.token],
  ];
  const rules = [
    "Only the wallet that made a will can add to it, take from it, change its heirs or period, or close it. Every one of those counts as a check-in.",
    "Heirs can claim only after a full check-in period passes with no check-in. Until an heir claims, the owner can still check in and keep full control.",
    "The first claim opens the will and fixes what it holds. Each heir then claims their share of each asset once; the last to claim an asset gets what's left, so nothing is stuck.",
    "The fee is set when a will is made (1% now, never above 3%) and is taken only from HYPE paid to heirs. Making a will, deposits, check-ins, withdrawals and tokens are free.",
    "The team can change only the fee for wills made later. Nobody can move what a will holds, including the Heir team.",
  ];
  return (
    <Section id="contracts" index={index} title="Contracts & guarantees">
      <div className="grid gap-5 lg:grid-cols-2">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-soft">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5">
              <span className="num text-gold">›</span>
              {r}
            </li>
          ))}
        </ul>
        <div className="divide-y divide-line self-start border border-line">
          {rows.map(([label, addr]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <span className="text-[13px] text-soft">{label}</span>
              {addr ? (
                <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="num break-all text-[11.5px] text-sea hover:underline">
                  {addr} ↗
                </a>
              ) : (
                <span className="num text-[11.5px] text-dim">at launch</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
