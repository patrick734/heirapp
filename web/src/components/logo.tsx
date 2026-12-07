import { SITE } from "@/config/site";

/** The Heir mark: a key (violet) whose teeth (green) are what's handed on. Drawn on a 64 grid. */
export const RING = "M20 20a12 12 0 1 1 0 24a12 12 0 1 1 0-24zM20 27a5 5 0 1 0 0 10a5 5 0 1 0 0-10z";
export const SHAFT = "M30 29h28v6H30z";
export const TEETH = "M43 35h6v10h-6zM52 35h6v7h-6z";
export const VIOLET = "#A78BFA";
export const GREEN = "#34D399";

export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={glow ? { filter: "drop-shadow(0 0 10px rgba(167,139,250,0.45))" } : undefined}>
      <path d={RING} fill={VIOLET} fillRule="evenodd" />
      <path d={SHAFT} fill={VIOLET} />
      <path d={TEETH} fill={GREEN} />
    </svg>
  );
}

/** The brand name as a logo, in violet. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-semibold tracking-tight text-gold ${className}`}>{SITE.brand.name}</span>;
}
