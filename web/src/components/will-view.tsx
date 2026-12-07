"use client";

import Link from "next/link";
import { useState } from "react";
import { formatUnits, isAddress, parseUnits, type Address } from "viem";
import { useAccount, useBalance, usePublicClient, useReadContract, useReadContracts } from "wagmi";
import { ELYSIUM, IS_LIVE } from "@/config/site";
import { erc20Abi } from "@/lib/abis";
import { explorerAddress } from "@/lib/chain";
import { heir, useCoin, useNames } from "@/lib/coins";
import { amount, short } from "@/lib/format";
import { confirmed, useNow } from "@/lib/hooks";
import { DAY, HYPE, PHASE, daysText, dueAt, editable, labelBytes, pctText, phase, toWill, type Will } from "@/lib/wills";
import { CoinArt } from "./coin-art";
import { HeirsEditor, newRow, type HeirRow, type Heirs } from "./heirs-editor";
import { Note, chip, dateText, until, useSend } from "./send";
import { PeriodPicker } from "./will-form";

type Raw = Parameters<typeof toWill>[0];
const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** One will: its countdown, heirs and holdings; the owner's controls, and each heir's claim. */
export function WillView({ id }: { id: bigint }) {
  const now = useNow();
  const { address } = useAccount();
  const q = useReadContract({ ...heir, functionName: "getWill", args: [id], query: { enabled: IS_LIVE, refetchInterval: 15_000 } });
  const names = useNames(q.data ? [(q.data as Raw).will.owner, ...(q.data as Raw).heirs] : []);
  if (!IS_LIVE) return <p className="panel p-5 text-[14px] text-soft">Wills appear here once Heir is live.</p>;
  if (q.isLoading) return <p className="panel p-5 text-[14px] text-muted">Loading will #{id.toString()}…</p>;
  if (!q.data) return <p className="panel p-5 text-[14px] text-soft">There&apos;s no will #{id.toString()}.</p>;
  const w = toWill(q.data as Raw);
  const p = phase(w, now);
  const isOwner = same(address, w.owner);
  const isHeir = !!address && w.heirs.some((h) => same(h, address));
  const who = (a: Address) => names(a) ?? short(a);

  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="label">Will #{w.id.toString()}</span>
            <h1 className="mt-1 break-words text-[24px] font-semibold tracking-tight sm:text-[32px]">{w.label || `Will #${w.id}`}</h1>
            <p className="num mt-1 text-[12px] text-muted">
              by{" "}
              <Link href={`/wallet/${w.owner}`} className="text-soft hover:text-sea">
                {who(w.owner)}
              </Link>
              {isOwner && <span className="text-gold"> (you)</span>} · made {dateText(w.createdAt)} · check in every {daysText(w.period)}
            </p>
          </div>
          <span className={`chip ${PHASE[p].tone}`}>
            <span className="dot !h-1.5 !w-1.5" />
            {PHASE[p].text}
          </span>
        </div>
        <Countdown w={w} now={now} isOwner={isOwner} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          <Holdings w={w} />
          <HeirList w={w} who={who} me={address} />
        </div>
        <div className="space-y-4">
          {isOwner && <OwnerBox w={w} />}
          {isHeir && <HeirBox w={w} me={address!} now={now} />}
          {!isOwner && !isHeir && (
            <div className="panel p-4 text-[13px] leading-relaxed text-soft sm:p-5">
              Only the wallet that made this will can change it, and only its heirs can claim from it. Connect one of those wallets to act on it.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Countdown({ w, now, isOwner }: { w: Will; now: number; isOwner: boolean }) {
  const p = phase(w, now);
  const left = Math.max(0, dueAt(w) - now);
  const used = Math.min(1, 1 - left / w.period);
  let line: string;
  if (p === "closed") line = "Its owner closed it and took everything back.";
  else if (p === "open") line = `Opened ${dateText(w.openedAt)}. What it held then is being claimed by the heirs; it can't be changed any more.`;
  else if (p === "due")
    line = isOwner
      ? `You haven't checked in since ${dateText(w.lastSeen)}. Your heirs can claim now. Check in to stop that (you still can until one of them claims).`
      : `No check-in since ${dateText(w.lastSeen)}. Heirs can claim now; the owner can still check in until one of them does.`;
  else line = `Last check-in ${dateText(w.lastSeen)}. Heirs can claim ${until(dueAt(w), now)} (${dateText(dueAt(w))}) unless the owner checks in before then.`;
  return (
    <div className="mt-4 border-t border-line pt-4">
      {(p === "live" || p === "soon" || p === "due") && (
        <div className="mb-2 h-1.5 w-full bg-line">
          <div className={`h-full ${p === "live" ? "bg-sea" : p === "soon" ? "bg-amber" : "bg-red"}`} style={{ width: `${Math.round(used * 100)}%` }} />
        </div>
      )}
      <p className="text-[13.5px] leading-relaxed text-soft">{line}</p>
    </div>
  );
}

function AssetName({ asset }: { asset: Address }) {
  const c = useCoin(asset === HYPE ? undefined : asset);
  const sym = asset === HYPE ? "HYPE" : c.symbol ? `$${c.symbol}` : short(asset);
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <CoinArt src={asset === HYPE ? null : c.image} symbol={asset === HYPE ? "HYPE" : c.symbol} size={30} />
      <span className="min-w-0">
        <span className="block truncate text-[13.5px] text-text">{sym}</span>
        {asset !== HYPE && (
          <a href={explorerAddress(asset)} target="_blank" rel="noreferrer" className="num block text-[11px] text-muted hover:text-sea">
            {c.name ? `${c.name} · ` : ""}
            {short(asset)} ↗
          </a>
        )}
      </span>
    </span>
  );
}

/** Token decimals for a set of assets (HYPE is 18). */
function useDecimals(assets: readonly Address[]) {
  const tokens = assets.filter((a) => a !== HYPE);
  const q = useReadContracts({
    allowFailure: true,
    contracts: tokens.map((address) => ({ address, abi: erc20Abi, functionName: "decimals" as const, chainId: ELYSIUM.id })),
    query: { enabled: tokens.length > 0, staleTime: 3_600_000 },
  });
  return (a: Address) => (a === HYPE ? 18 : ((q.data?.[tokens.indexOf(a)]?.result as number | undefined) ?? 18));
}

function Holdings({ w }: { w: Will }) {
  const dec = useDecimals(w.assets);
  const rows = w.assets.map((a, i) => [a, w.amounts[i]] as const).filter(([a, v]) => a === HYPE || v > 0n);
  return (
    <div className="panel p-4 sm:p-5">
      <span className="label block">{w.openedAt ? "Left to claim" : "What it holds"}</span>
      <div className="mt-3 divide-y divide-line border border-line">
        {rows.map(([a, v]) => (
          <div key={a} className="flex items-center justify-between gap-3 px-3 py-2.5">
            <AssetName asset={a} />
            <span className="num text-[14px] text-soft">{amount(v, dec(a))}</span>
          </div>
        ))}
      </div>
      {!w.openedAt && !w.closed && (
        <p className="mt-2 text-[12px] text-muted">
          Heirs get their share of each, at the time the will is opened. {w.feeBps ? `${pctText(w.feeBps)} of the HYPE they claim goes to the Heir fee vault; tokens aren't charged.` : "There's no fee on this will."}
        </p>
      )}
    </div>
  );
}

function HeirList({ w, who, me }: { w: Will; who: (a: Address) => string; me?: Address }) {
  const opened = !!w.openedAt;
  const pairs = opened ? w.heirs.flatMap((h) => w.assets.map((a) => [h, a] as const)) : [];
  const q = useReadContracts({
    contracts: pairs.map(([h, a]) => ({ ...heir, functionName: "claimed" as const, args: [w.id, h, a] as const })),
    query: { enabled: opened, refetchInterval: 15_000 },
  });
  const done = (h: Address) => pairs.filter(([x], i) => x === h && q.data?.[i]?.result === true).length;
  return (
    <div className="panel p-4 sm:p-5">
      <span className="label block">Heirs</span>
      <div className="mt-3 divide-y divide-line border border-line">
        {w.heirs.map((h, i) => (
          <div key={h} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2.5">
            <Link href={`/wallet/${h}`} className="num min-w-0 truncate text-[13px] text-soft hover:text-sea">
              {who(h)}
              {same(h, me) && <span className="text-gold"> (you)</span>}
            </Link>
            <span className="num flex items-center gap-3 text-[13px]">
              {opened && <span className="text-[11.5px] text-muted">{done(h) ? "claimed" : "not claimed yet"}</span>}
              <span className="text-gold">{pctText(w.shares[i])}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------------------------------- the heir

function HeirBox({ w, me, now }: { w: Will; me: Address; now: number }) {
  const { busy, msg, run } = useSend();
  const dec = useDecimals(w.assets);
  const q = useReadContract({ ...heir, functionName: "dueTo", args: [w.id, me], query: { refetchInterval: 15_000 } });
  const [assets, amounts] = (q.data as readonly [readonly Address[], readonly bigint[]] | undefined) ?? [[], []];
  const p = phase(w, now);
  const canClaim = p === "due" || p === "open";
  const owed = assets.map((a, i) => [a, amounts[i]] as const).filter(([, v]) => v > 0n);
  const share = w.shares[w.heirs.findIndex((h) => same(h, me))] ?? 0;
  const claim = (list: Address[]) =>
    run((wr) => wr({ ...heir, functionName: "claim", args: [w.id, list] }), w.openedAt ? "Claimed." : "You opened the will and claimed your share.");

  return (
    <div className="panel space-y-3 p-4 sm:p-5">
      <span className="label block">Your share · {pctText(share)}</span>
      {owed.length === 0 ? (
        <p className="text-[13px] text-soft">{w.closed ? "The owner closed this will." : w.openedAt ? "You've claimed everything that's yours." : "Nothing in it yet."}</p>
      ) : (
        <div className="divide-y divide-line border border-line">
          {owed.map(([a, v]) => (
            <div key={a} className="flex items-center justify-between gap-3 px-3 py-2">
              <AssetName asset={a} />
              <span className="flex items-center gap-2">
                <span className="num text-[13.5px] text-soft">{amount(v, dec(a))}</span>
                {canClaim && owed.length > 1 && (
                  <button type="button" onClick={() => void claim([a])} disabled={!!busy} className="btn h-8 !px-2.5 text-[11px]">
                    Claim
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
      {!canClaim && !w.closed && owed.length > 0 && (
        <p className="text-[12.5px] text-muted">
          What you&apos;d get at today&apos;s holdings (after the fee on HYPE). You can claim {until(dueAt(w), now)} if the owner doesn&apos;t check in before then.
        </p>
      )}
      {canClaim && owed.length > 0 && (
        <button type="button" onClick={() => void claim(owed.map(([a]) => a))} disabled={!!busy} className="btn btn-gold h-11 w-full">
          {busy ?? (owed.length > 1 ? "Claim all" : "Claim")}
        </button>
      )}
      {canClaim && !w.openedAt && owed.length > 0 && (
        <p className="text-[12px] text-muted">The first claim opens the will: what it holds is fixed, and the owner can&apos;t change it after that.</p>
      )}
      <Note msg={msg} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------- the owner

function OwnerBox({ w }: { w: Will }) {
  const check = useSend();
  const closing = useSend();
  const [tab, setTab] = useState<"add" | "take" | "heirs" | "settings">("add");
  if (!editable(w))
    return (
      <div className="panel space-y-2 p-4 text-[13px] text-soft sm:p-5">
        <span className="label block">Your will</span>
        <p>{w.closed ? "You closed this will and everything in it came back to you." : "An heir opened this will, so it can't be changed any more."}</p>
        <Note msg={closing.msg ?? check.msg} />
      </div>
    );
  const tabs = [
    ["add", "Add"],
    ["take", "Take out"],
    ["heirs", "Heirs"],
    ["settings", "Settings"],
  ] as const;
  return (
    <div className="panel space-y-4 p-4 sm:p-5">
      <div className="space-y-2">
        <span className="label block">Your will</span>
        <button
          type="button"
          onClick={() => void check.run((wr) => wr({ ...heir, functionName: "checkIn", args: [[w.id]] }), "Checked in. The countdown starts again from now.")}
          disabled={!!check.busy}
          className="btn btn-gold h-11 w-full"
        >
          {check.busy ?? "Check in"}
        </button>
        <Note msg={check.msg} />
      </div>
      <div className="grid grid-cols-4 border border-line">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`num h-9 text-[10.5px] uppercase tracking-[0.08em] ${tab === k ? "bg-gold text-[#12082b]" : "text-muted hover:text-text"}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === "add" && <AddBox w={w} />}
      {tab === "take" && <TakeBox w={w} />}
      {tab === "heirs" && <EditHeirs w={w} />}
      {tab === "settings" && <Settings w={w} closing={closing} />}
      <p className="text-[11.5px] text-muted">Every change here counts as a check-in.</p>
    </div>
  );
}

function AmountInput({ value, setValue, unit, max, maxText }: { value: string; setValue: (s: string) => void; unit: string; max?: string; maxText?: string }) {
  return (
    <div>
      {max != null && (
        <div className="flex justify-end">
          <button type="button" onClick={() => setValue(max)} className="num text-[11px] text-muted hover:text-soft">
            {maxText}
          </button>
        </div>
      )}
      <div className="mt-1 flex h-10 items-center border border-line bg-panel-2 focus-within:border-gold/60">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ""))}
          inputMode="decimal"
          placeholder="0"
          aria-label="amount"
          className="num h-full min-w-0 flex-1 bg-transparent px-3 text-[13.5px] outline-none"
        />
        <span className="num truncate px-3 text-[12px] text-muted">{unit}</span>
      </div>
    </div>
  );
}

const parse = (v: string, d: number) => {
  try {
    return v ? parseUnits(v, d) : 0n;
  } catch {
    return 0n;
  }
};

function AddBox({ w }: { w: Will }) {
  const { address } = useAccount();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { busy, msg, run } = useSend();
  const [kind, setKind] = useState<"hype" | "token">("hype");
  const [token, setToken] = useState("");
  const [qty, setQty] = useState("");
  const t = isAddress(token) ? (token as Address) : undefined;
  const c = useCoin(t);
  const hypeBal = useBalance({ address, chainId: ELYSIUM.id, query: { enabled: !!address } }).data?.value;
  const reads = useReadContracts({
    contracts: [
      { address: t!, abi: erc20Abi, functionName: "balanceOf", args: [address!], chainId: ELYSIUM.id },
      { address: t!, abi: erc20Abi, functionName: "allowance", args: [address!, heir.address], chainId: ELYSIUM.id },
    ],
    query: { enabled: !!t && !!address, refetchInterval: 15_000 },
  });
  const tokBal = reads.data?.[0]?.result as bigint | undefined;
  const allowance = reads.data?.[1]?.result as bigint | undefined;
  const d = kind === "hype" ? 18 : (c.decimals ?? 18);
  const amt = parse(qty, d);
  const bal = kind === "hype" ? hypeBal : tokBal;
  const full = w.assets.length - 1 >= 20 && !w.assets.some((a) => same(a, t));
  const problem =
    kind === "token" && !t ? "Paste the token's address." : kind === "token" && c.loading ? "Loading the token…" : kind === "token" && full ? "This will already holds 20 tokens." : !amt ? "Enter an amount." : bal != null && amt > bal ? "That's more than your wallet has." : null;
  const needsApproval = kind === "token" && (allowance ?? 0n) < amt;

  const add = () =>
    run(
      async (wr) => {
        if (kind === "hype") return wr({ ...heir, functionName: "deposit", args: [w.id], value: amt });
        if (needsApproval) {
          const h = await wr({ address: t!, abi: erc20Abi, functionName: "approve", args: [heir.address, amt], chainId: ELYSIUM.id });
          await confirmed(pc!, h);
        }
        return wr({ ...heir, functionName: "depositToken", args: [w.id, t!, amt] });
      },
      "Added to the will.",
    ).then((r) => r && setQty(""));

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <button type="button" onClick={() => setKind("hype")} className={chip(kind === "hype")}>
          HYPE
        </button>
        <button type="button" onClick={() => setKind("token")} className={chip(kind === "token")}>
          A coin or token
        </button>
      </div>
      {kind === "token" && (
        <div>
          <input
            value={token}
            onChange={(e) => setToken(e.target.value.trim())}
            placeholder="0x… token address (any Montra coin)"
            aria-label="token"
            spellCheck={false}
            className="num h-10 w-full border border-line bg-panel-2 px-3 text-[12.5px] outline-none focus:border-gold/60"
          />
          {t && (
            <div className="mt-2">
              {c.symbol ? <AssetName asset={t} /> : !c.loading && <p className="text-[12px] text-amber">That doesn&apos;t look like a token.</p>}
            </div>
          )}
        </div>
      )}
      <AmountInput
        value={qty}
        setValue={setQty}
        unit={kind === "hype" ? "HYPE" : c.symbol ? `$${c.symbol}` : "tokens"}
        max={bal != null ? formatUnits(kind === "hype" && bal > 10n ** 16n ? bal - 10n ** 16n : bal, d) : undefined}
        maxText={bal != null ? `wallet ${amount(bal, d)}` : undefined}
      />
      <button type="button" onClick={() => void add()} disabled={!!problem || !!busy} className="btn btn-gold h-10 w-full">
        {busy ?? (needsApproval ? "Approve and add" : "Add")}
      </button>
      {problem && !busy && <p className="text-[12px] text-muted">{problem}</p>}
      <Note msg={msg} />
    </div>
  );
}

function TakeBox({ w }: { w: Will }) {
  const { busy, msg, run } = useSend();
  const dec = useDecimals(w.assets);
  const held = w.assets.map((a, i) => [a, w.amounts[i]] as const).filter(([, v]) => v > 0n);
  const [pick, setPick] = useState<Address>(HYPE);
  const [qty, setQty] = useState("");
  const asset = held.some(([a]) => a === pick) ? pick : held[0]?.[0];
  const have = held.find(([a]) => a === asset)?.[1] ?? 0n;
  const d = asset ? dec(asset) : 18;
  const amt = parse(qty, d);
  const problem = !held.length ? "The will holds nothing right now." : !amt ? "Enter an amount." : amt > have ? "That's more than the will holds." : null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {held.map(([a]) => (
          <button key={a} type="button" onClick={() => (setPick(a), setQty(""))} className={chip(a === asset)}>
            <Sym asset={a} />
          </button>
        ))}
      </div>
      {asset && <AmountInput value={qty} setValue={setQty} unit={asset === HYPE ? "HYPE" : "tokens"} max={formatUnits(have, d)} maxText={`in the will ${amount(have, d)}`} />}
      <button
        type="button"
        onClick={() => void run((wr) => wr({ ...heir, functionName: "withdraw", args: [w.id, asset!, amt] }), "Taken out, back to your wallet.").then((r) => r && setQty(""))}
        disabled={!!problem || !!busy}
        className="btn h-10 w-full"
      >
        {busy ?? "Send to my wallet"}
      </button>
      {problem && !busy && <p className="text-[12px] text-muted">{problem}</p>}
      <Note msg={msg} />
    </div>
  );
}

function Sym({ asset }: { asset: Address }) {
  const c = useCoin(asset === HYPE ? undefined : asset);
  return <>{asset === HYPE ? "HYPE" : c.symbol ? `$${c.symbol}` : short(asset)}</>;
}

function EditHeirs({ w }: { w: Will }) {
  const { address } = useAccount();
  const { busy, msg, run } = useSend();
  const [rows, setRows] = useState<HeirRow[]>(() => w.heirs.map((h, i) => newRow(h, String(w.shares[i] / 100))));
  const [heirs, setHeirs] = useState<Heirs>({ heirs: [], shares: [], problem: "Looking up names…" });
  const unchanged =
    heirs.heirs.length === w.heirs.length && heirs.heirs.every((h, i) => same(h, w.heirs[i]) && heirs.shares[i] === w.shares[i]);
  return (
    <div className="space-y-3">
      <HeirsEditor rows={rows} setRows={setRows} owner={address} onChange={setHeirs} />
      <button
        type="button"
        onClick={() => void run((wr) => wr({ ...heir, functionName: "setHeirs", args: [w.id, heirs.heirs, heirs.shares] }), "Heirs saved.")}
        disabled={!!heirs.problem || unchanged || !!busy}
        className="btn btn-gold h-10 w-full"
      >
        {busy ?? "Save heirs"}
      </button>
      {heirs.problem && !busy && <p className="text-[12px] text-muted">{heirs.problem}</p>}
      <Note msg={msg} />
    </div>
  );
}

function Settings({ w, closing }: { w: Will; closing: ReturnType<typeof useSend> }) {
  const period = useSend();
  const rename = useSend();
  const [days, setDays] = useState(String(w.period / DAY));
  const [label, setLabel] = useState(w.label);
  const [sure, setSure] = useState(false);
  const n = Number(days);
  const periodOk = Number.isInteger(n) && n >= 7 && n <= 730 && n * DAY !== w.period;
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <PeriodPicker days={days} setDays={setDays} />
        <button
          type="button"
          onClick={() => void period.run((wr) => wr({ ...heir, functionName: "setPeriod", args: [w.id, n * DAY] }), "Check-in period changed.")}
          disabled={!periodOk || !!period.busy}
          className="btn h-10 w-full"
        >
          {period.busy ?? "Save period"}
        </button>
        <Note msg={period.msg} />
      </div>
      <div className="space-y-2">
        <span className="label block">Name</span>
        <input value={label} onChange={(e) => setLabel(e.target.value)} aria-label="name" className="h-10 w-full border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60" />
        <button
          type="button"
          onClick={() => void rename.run((wr) => wr({ ...heir, functionName: "setLabel", args: [w.id, label.trim()] }), "Renamed.")}
          disabled={label.trim() === w.label || labelBytes(label.trim()) > 40 || !!rename.busy}
          className="btn h-10 w-full"
        >
          {rename.busy ?? "Save name"}
        </button>
        <Note msg={rename.msg} />
      </div>
      <div className="space-y-2 border-t border-line pt-4">
        <span className="label block">Close the will</span>
        <p className="text-[12.5px] text-muted">Everything in it comes back to your wallet and it can&apos;t be used again.</p>
        <button
          type="button"
          onClick={() => (sure ? void closing.run((wr) => wr({ ...heir, functionName: "close", args: [w.id] }), "Closed. Everything came back to your wallet.") : setSure(true))}
          disabled={!!closing.busy}
          className={`btn h-10 w-full ${sure ? "border-red/60 text-red" : ""}`}
        >
          {closing.busy ?? (sure ? "Yes, close it and take everything back" : "Close and take everything back")}
        </button>
        <Note msg={closing.msg} />
      </div>
    </div>
  );
}

