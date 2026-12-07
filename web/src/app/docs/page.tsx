import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

export default function Docs() {
  const t = SITE.brand.ticker;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Heir does",
      body: (
        <p>
          Heir is for wills on Elysium (chain {ELYSIUM.id}). A will holds HYPE and tokens (Montra coins or any other) for the heirs you name, each with a share. You check
          in now and then. If you ever stop, and a full check-in period passes, your heirs can claim their shares. Until then the will is entirely yours: you can add,
          take out, change heirs or close it at any time.
        </p>
      ),
    },
    {
      id: "make",
      title: "Making a will",
      body: (
        <Bullets
          items={[
            <>Name 1 to 10 heirs as wallets (0x…) or name.ely names, each with a share. The shares must add up to 100%. Your own wallet can&apos;t be an heir; a backup wallet you control can.</>,
            <>Pick a check-in period from 7 days to 2 years. Choose one you&apos;ll reliably keep: if you miss it, your heirs can claim.</>,
            <>Put in HYPE when you make it, or later. Add coins or tokens on the will&apos;s page (approve first). A will can hold up to 20 different tokens.</>,
            <>The name you give it is public on-chain, like everything else about it. Don&apos;t put anything private in it.</>,
          ]}
        />
      ),
    },
    {
      id: "checkin",
      title: "Checking in",
      body: (
        <Bullets
          items={[
            <>Press Check in on the will&apos;s page, or Check in on all under Your wills. The countdown starts again from a full period.</>,
            <>Anything else you do to the will also counts as a check-in: adding, taking out, changing heirs, period or name.</>,
            <>Heir doesn&apos;t send reminders. Put one in your calendar well before each due date.</>,
            <>Late? Once the period passes, heirs can claim, but you can still check in until one of them actually does. After the first claim the will is open and can&apos;t be changed.</>,
          ]}
        />
      ),
    },
    {
      id: "heirs",
      title: "For heirs",
      body: (
        <Bullets
          items={[
            <>Connect your wallet: wills that name you are under Left to you. Each shows your share, what you&apos;d get at today&apos;s holdings, and when it becomes claimable.</>,
            <>Once a will is due, press Claim. The first claim from any heir opens the will and fixes what it holds. Each heir then claims their share of each asset, once.</>,
            <>The last heir to claim an asset gets whatever is left of it, so rounding never leaves anything stuck.</>,
            <>If one token can&apos;t be moved (for example it&apos;s paused), claim the others on their own and come back for it later.</>,
            <>Make sure you&apos;ll always have access to the wallet you were named with: nobody can change it but the will&apos;s owner.</>,
          ]}
        />
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: (
        <p>
          The only fee is taken from HYPE paid to heirs: 1% at launch, never above 3%, and fixed for each will when it&apos;s made. It goes to the fee vault, which sends it
          only to the treasury. Making a will, deposits, check-ins, withdrawals, closing, and tokens are never charged. The owner of the contracts can change the fee for wills
          made later, and nothing else. ${t} is Heir&apos;s token on Montra.
        </p>
      ),
    },
    {
      id: "limits",
      title: "What Heir can't do",
      body: (
        <Bullets
          items={[
            <>It can&apos;t tell why you stopped checking in. Losing your keys, forgetting, or being unable to act all look the same: after the period, your heirs can claim.</>,
            <>It only holds what you put in the will. Coins left in your wallet aren&apos;t covered.</>,
            <>It isn&apos;t a legal will and doesn&apos;t replace one. Talk to a professional about how it fits with your estate where you live.</>,
          ]}
        />
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Heir", SITE.addresses.heir],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "For developers",
      body: (
        <p>
          <span className="num">create(heirs, shares, period, label)</span> (payable: HYPE to put in; shares in basis points adding up to 10000),{" "}
          <span className="num">checkIn(ids)</span>, <span className="num">deposit(id)</span> (payable), <span className="num">depositToken(id, token, amount)</span> (approve
          first), <span className="num">withdraw(id, asset, amount)</span> (HYPE is address 0), <span className="num">setHeirs</span>, <span className="num">setPeriod</span>,{" "}
          <span className="num">setLabel</span>, <span className="num">close(id)</span>, <span className="num">claim(id, assets)</span>. Reads:{" "}
          <span className="num">getWill(s)</span>, <span className="num">willCount</span>, <span className="num">willsOf</span>, <span className="num">heirOf</span>,{" "}
          <span className="num">isDue</span>, <span className="num">dueAt</span>, <span className="num">dueTo</span>, <span className="num">shareOf</span>,{" "}
          <span className="num">claimed</span>. Events: <span className="num">Created</span>, <span className="num">HeirsSet</span>, <span className="num">CheckedIn</span>,{" "}
          <span className="num">Deposited</span>, <span className="num">Withdrawn</span>, <span className="num">Opened</span>, <span className="num">Claimed</span>,{" "}
          <span className="num">Closed</span>.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>Wills on Elysium: HYPE and tokens held for the heirs you name, claimable only if you stop checking in. Until then, everything in it stays yours.</p>}
      sections={sections}
    />
  );
}
