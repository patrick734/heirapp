import { Contracts } from "@/components/contracts";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Lookup } from "@/components/lookup";
import { Section } from "@/components/ui";
import { WillForm } from "@/components/will-form";
import { Mine } from "@/components/will-list";

const STEPS = [
  ["Make a will", "Name your heirs (0x… or name.ely) and their shares, and pick a check-in period: 7 days to 2 years. Put in HYPE and any coins or tokens."],
  ["Check in", "One click resets the countdown. Adding, taking out or changing anything counts too. Until it's opened, the will is fully yours: take everything back any time."],
  ["If you stop", "Once a full period passes with no check-in, any heir can claim. The first claim opens the will; each heir then takes their share of everything in it."],
] as const;

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="py-8 sm:py-12">
          <span className="label !text-sea">Wills on Elysium mainnet</span>
          <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
            Your HYPE and coins, to the people you choose. <span className="text-gold">Only if you stop checking in.</span>
          </h1>
          <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-soft">
            If you lose your keys or can&apos;t act any more, whatever sits in your wallet is stuck there for good. A will on Heir holds HYPE and tokens for the
            heirs you name. Check in now and then; if you ever stop, they can claim their shares. Nobody else can touch it, the Heir team included.
          </p>
        </div>
        <Section id="make" index="01" title="Make a will">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <WillForm />
            <ol className="space-y-4 self-start border border-line bg-panel-2 p-4">
              {STEPS.map(([t, d], i) => (
                <li key={t} className="flex gap-3">
                  <span className="num text-[12px] text-sea">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    <span className="block text-[14px] font-semibold text-text">{t}</span>
                    <span className="mt-1 block text-[13px] leading-relaxed text-soft">{d}</span>
                  </span>
                </li>
              ))}
              <li className="border-t border-line pt-3 text-[12px] leading-relaxed text-muted">
                Heir doesn&apos;t send reminders. Put one in your calendar well before each due date, and tell your heirs the will exists and where to find it.
              </li>
            </ol>
          </div>
        </Section>
        <Mine index={["02", "03"]} />
        <Lookup index="04" />
        <Contracts index="05" />
      </main>
      <Footer />
    </div>
  );
}
