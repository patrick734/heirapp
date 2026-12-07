"use client";

import Link from "next/link";
import type { Address } from "viem";
import { useAccount } from "wagmi";
import { IS_LIVE } from "@/config/site";
import { heir, useNames } from "@/lib/coins";
import { amount, short } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { PHASE, dueAt, editable, pctText, phase, useMyIds, useWills, type Will } from "@/lib/wills";
import { Note, until, useSend } from "./send";
import { Section } from "./ui";

/** A will as a row: name, status, countdown, HYPE held, and (for an heir) their share. */
function WillRow({ w, now, me, who }: { w: Will; now: number; me?: Address; who: (a: Address) => string }) {
  const p = phase(w, now);
  const i = me ? w.heirs.findIndex((h) => h.toLowerCase() === me.toLowerCase()) : -1;
  const tokens = w.assets.length - 1;
  const when =
    p === "closed" ? "closed" : p === "open" ? "opened" : p === "due" ? `due since ${until(dueAt(w), now).replace(" ago", "")}` : `due ${until(dueAt(w), now)}`;
  return (
    <Link href={`/will/${w.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3.5 py-3 hover:bg-panel-2">
      <span className="min-w-0">
        <span className="block truncate text-[14px] text-text">
          <span className="num text-[12px] text-dim">#{w.id.toString()} </span>
          {w.label || "Untitled will"}
        </span>
        <span className="num block text-[11.5px] text-muted">
          {i >= 0 ? `by ${who(w.owner)} · your share ${pctText(w.shares[i])}` : `${w.heirs.length} heir${w.heirs.length > 1 ? "s" : ""}`} · {amount(w.amounts[0])} HYPE
          {tokens > 0 ? ` + ${tokens} token${tokens > 1 ? "s" : ""}` : ""}
        </span>
      </span>
      <span className="flex items-center gap-3">
        <span className="num text-[11.5px] text-muted">{when}</span>
        <span className={`chip ${PHASE[p].tone}`}>{PHASE[p].text}</span>
      </span>
    </Link>
  );
}

function List({ ids, empty, me }: { ids: readonly bigint[]; empty: string; me?: Address }) {
  const now = useNow();
  const { list, loading } = useWills(ids);
  const who = useNames(list.map((w) => w.owner));
  if (loading) return <p className="text-[13px] text-muted">Loading…</p>;
  if (!list.length) return <p className="text-[13px] text-muted">{empty}</p>;
  return (
    <div className="divide-y divide-line border border-line">
      {list.map((w) => (
        <WillRow key={w.id.toString()} w={w} now={now} me={me} who={(a) => who(a) ?? short(a)} />
      ))}
    </div>
  );
}

/** The connected wallet's wills (with one check-in for all of them) and the wills that name it as an heir. */
export function Mine({ index }: { index: [string, string] }) {
  const { address } = useAccount();
  const { made, named } = useMyIds(address);
  const { list } = useWills(made);
  const { busy, msg, run } = useSend();
  const open = list.filter(editable).map((w) => w.id);
  const checkAll = () => run((w) => w({ ...heir, functionName: "checkIn", args: [open] }), `Checked in on ${open.length} will${open.length > 1 ? "s" : ""}.`);
  const off = !IS_LIVE ? "Wills appear here once Heir is live." : !address ? "Connect your wallet to see them." : null;
  return (
    <>
      <Section
        id="mine"
        index={index[0]}
        title="Your wills"
        right={
          open.length > 0 && (
            <button type="button" onClick={() => void checkAll()} disabled={!!busy} className="btn btn-gold h-9">
              {busy ?? (open.length > 1 ? `Check in on all ${open.length}` : "Check in")}
            </button>
          )
        }
      >
        <div className="space-y-2">
          <Note msg={msg} />
          {off ? <p className="text-[13px] text-muted">{off}</p> : <List ids={made} empty="You haven't made a will yet." />}
        </div>
      </Section>
      <Section id="heir" index={index[1]} title="Left to you">
        {off ? (
          <p className="text-[13px] text-muted">{off}</p>
        ) : (
          <List ids={named} me={address} empty="No will names this wallet as an heir. If someone tells you they did, check they used this exact wallet." />
        )}
      </Section>
    </>
  );
}

/** Any wallet's wills and the wills that name it. */
export function WalletWills({ wallet }: { wallet: Address }) {
  const { made, named, loading } = useMyIds(wallet);
  if (!IS_LIVE) return <p className="panel p-5 text-[14px] text-soft">Wills appear here once Heir is live.</p>;
  if (loading) return <p className="panel p-5 text-[14px] text-muted">Loading…</p>;
  return (
    <div className="space-y-4">
      <Section id="made" index="01" title="Wills it made">
        <List ids={made} empty="None." />
      </Section>
      <Section id="named" index="02" title="Wills that name it as an heir">
        <List ids={named} me={wallet} empty="None." />
      </Section>
    </div>
  );
}
