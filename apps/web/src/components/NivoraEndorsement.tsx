interface NivoraEndorsementProps {
  variant?: "header" | "footer" | "auth" | "about";
  className?: string;
}

const NIVORA_URL = "https://nivora.web.app/";

/**
 * Subtle parent-company endorsement for NIVORA.
 * Preserves FINORA as the primary product identity across all placements.
 */
export function NivoraEndorsement({
  variant = "footer",
  className = "",
}: NivoraEndorsementProps) {
  const label =
    variant === "footer"
      ? "FINORA — A NIVORA Product"
      : variant === "about"
        ? "FINORA is a product of NIVORA."
        : "A NIVORA Product";

  const imgSize = variant === "header" || variant === "footer" ? "h-3.5" : "h-4";

  return (
    <a
      href={NIVORA_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="NIVORA official website (opens in a new tab)"
      className={`inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-medium tracking-wide transition-opacity hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C9F5] rounded-md ${
        variant === "footer" ? "opacity-75" : "opacity-85"
      } ${className}`}
      style={{ color: "var(--text-muted)" }}
    >
      <img
        src="/assets/branding/nivora-logo.png"
        alt="NIVORA"
        className={`${imgSize} w-auto object-contain select-none flex-shrink-0`}
      />
      <span className="hover:text-[#8DEEFF] transition-colors">{label}</span>
    </a>
  );
}
