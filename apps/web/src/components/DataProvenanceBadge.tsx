export type ProvenanceBadgeKind =
  | "VERIFIED"
  | "CALCULATED"
  | "AI-GENERATED"
  | "DELAYED"
  | "STALE"
  | "SYNTHETIC"
  | "SIMULATED"
  | "UNAVAILABLE"
  | "RESTRICTED"
  | "FRESH"
  | "MARKET_CLOSED"
  | "NAV_PENDING"
  | "LIVE";

const BADGE_STYLES: Record<string, string> = {
  VERIFIED: "bg-[#00C9F5]/14 text-[#8DEEFF] border-[#00C9F5]/35",
  FRESH: "bg-[#00C9F5]/14 text-[#8DEEFF] border-[#00C9F5]/35",
  LIVE: "bg-emerald-500/15 text-emerald-300 border-emerald-400/35",
  CALCULATED: "bg-[#087BEE]/16 text-[#93C5FD] border-[#087BEE]/40",
  "AI-GENERATED": "bg-indigo-500/15 text-indigo-300 border-indigo-400/35",
  DELAYED: "bg-[#F5B928]/14 text-[#FFD86B] border-[#F5B928]/35",
  SYNTHETIC: "bg-[#F5B928]/14 text-[#FFD86B] border-[#F5B928]/35",
  SIMULATED: "bg-[#F5B928]/14 text-[#FFD86B] border-[#F5B928]/35",
  STALE: "bg-rose-500/15 text-rose-300 border-rose-400/35",
  RESTRICTED: "bg-rose-500/15 text-rose-300 border-rose-400/35",
  MARKET_CLOSED: "bg-[#087BEE]/15 text-[#8DEEFF] border-[#087BEE]/35",
  NAV_PENDING: "bg-[#087BEE]/15 text-[#D4E4FF] border-[#8DEEFF]/30",
  UNAVAILABLE: "bg-[#071B49]/70 text-[#8FA6CF] border-[#8FA6CF]/25",
};

export function DataProvenanceBadge({
  kind,
  label,
}: {
  kind: string;
  label?: string;
}) {
  const normalized = kind.trim().toUpperCase();
  const cls = BADGE_STYLES[normalized] ?? BADGE_STYLES.UNAVAILABLE;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${cls}`}
    >
      {label ?? normalized}
    </span>
  );
}
