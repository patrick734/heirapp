/**
 * Every setting for the Heir site lives here. Until Heir's address is set, the site shows its pre-launch state.
 */

export const SITE = {
  brand: {
    name: "Heir",
    ticker: "HEIR",
    tagline: "Wills on Elysium. Lock HYPE and coins for the heirs you name; if you stop checking in, they can claim their shares.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    heir: "0xA839dfc173d0606dd758A349677D573289aDA1e0" as `0x${string}` | "",
    feeVault: "0x3D4eeBE22D9EAD7d222fBBfE649ca6239C7EB43c" as `0x${string}` | "",
    /** The $HEIR token, once launched on Montra. */
    token: "" as `0x${string}` | "",
  },
  /** Block Heir was deployed at. */
  deployBlock: 19144091,

  /** ElyNames on Elysium, for typing heirs as name.ely and showing names next to wallets. */
  elyNames: {
    resolver: "0xa4E247B5ACE7c8dCD0215018B296e6FBE2AD0B25" as `0x${string}`,
    reverse: "0xCa82F7456C08E7412F5F861D1eBA488428D9f283" as `0x${string}`,
  },

  /** How ipfs:// links (coin metadata and images) are fetched. */
  ipfsGateway: "https://ipfs.io/ipfs/",
  will: {
    /** Quick picks for the check-in period, in days (the contract allows 7 to 730). */
    periods: [30, 90, 180, 365],
    /** The pick a new will starts with. */
    defaultPeriod: 90,
    minDays: 7,
    maxDays: 730,
    maxHeirs: 10,
    /** A will shows "check in soon" when this share of its period is left (or 7 days, whichever is longer). */
    warnShare: 0.2,
  },

  links: {
    /** The site's own address: share cards and links on X use it. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://heir.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once Heir's address is set. */
export const IS_LIVE = Boolean(SITE.addresses.heir);
