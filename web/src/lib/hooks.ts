"use client";

import { useEffect, useState } from "react";
import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError, type TransactionReceipt } from "viem";
import { useAccount, useConnect, useSwitchChain } from "wagmi";
import { ELYSIUM } from "@/config/site";

/** A clock that ticks every second, for countdowns. */
export function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Connected, and on Elysium: connects or switches (adding the network to the wallet if needed) first. */
export function useReadyWallet() {
  const { address, isConnected, chainId } = useAccount();
  const { connectAsync, connectors } = useConnect();
  const { switchChainAsync } = useSwitchChain();
  const onElysium = chainId === ELYSIUM.id;
  const ensure = async () => {
    if (!isConnected) {
      const c = connectors[0];
      if (!c) throw new Error("No browser wallet found. Install MetaMask, Rabby or OKX Wallet.");
      await connectAsync({ connector: c, chainId: ELYSIUM.id });
    }
    if (chainId !== ELYSIUM.id) await switchChainAsync({ chainId: ELYSIUM.id });
  };
  return { address, isConnected, onElysium, ensure };
}

const FRIENDLY: Record<string, string> = {
  BadWill: "There's no will with that number.",
  BadHeirs: "Check the heirs: 1 to 10 different wallets (not yours), each with a share above zero, adding up to exactly 100%.",
  BadPeriod: "The check-in period has to be between 7 days and 2 years.",
  BadLabel: "The name is too long (40 characters at most).",
  BadAmount: "Check the amount: above zero, and no more than the will holds.",
  BadAsset: "That isn't a token this will holds (or held when it was opened).",
  TooManyTokens: "A will can hold up to 20 different tokens. Take one out first.",
  NotOwner: "Only the wallet that made this will can do that.",
  NotHeir: "This wallet isn't one of the will's heirs.",
  NotDue: "Not yet: the owner checked in within the period, so the will can't be claimed.",
  Locked: "This will is open (an heir has claimed from it) or closed, so it can't be changed.",
  AlreadyClaimed: "You've already claimed that.",
  TransferFailed: "A payment couldn't be delivered. Nothing was changed.",
};

/** Turns wallet and contract errors into a sentence anyone can act on. */
export function explain(e: unknown): string {
  if (e instanceof BaseError) {
    if (e.walk((x) => x instanceof UserRejectedRequestError)) return "You cancelled it in your wallet.";
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
    const name = revert?.data?.errorName;
    if (name && FRIENDLY[name]) return FRIENDLY[name];
    if (/insufficient funds/i.test(e.message)) return "Not enough HYPE in your wallet for gas.";
    return e.shortMessage || e.message;
  }
  return e instanceof Error ? e.message : "Something went wrong.";
}

/**
 * Waits for a transaction and throws if it reverted. (Waiting alone resolves for a reverted transaction too, which
 * would let the site report success for something that didn't happen.)
 */
export async function confirmed(
  pc: {
    waitForTransactionReceipt: (a: { hash: `0x${string}` }) => Promise<TransactionReceipt>;
  },
  hash: `0x${string}`,
) {
  const r = await pc.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error("The transaction failed on-chain, so nothing changed. Refresh and check the details, then try again.");
  return r;
}
