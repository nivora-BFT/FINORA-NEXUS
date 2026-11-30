import { useTheme } from "../context/ThemeContext";

interface FinoraBrandLogoProps {
  variant?: "full" | "compact";
  surface?: "auto" | "dark" | "light";
  className?: string;
}

/**
 * Official Finora Brand Logo component.
 * Preserves the exact supplied Finora wordmark, flowing F, gold rupee R,
 * and AI robot mascot without altering typography or proportions.
 */
export function FinoraBrandLogo({
  variant = "full",
  surface = "auto",
  className = "",
}: FinoraBrandLogoProps) {
  const { isDark } = useTheme();
  const onDarkSurface = surface === "dark" || (surface === "auto" && isDark);

  if (variant === "compact") {
    return (
      <div className={`inline-flex items-center gap-2 ${className}`}>
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4F8FF]/95 p-1.5 ring-1 ring-[#00C9F5]/35 shadow-sm">
          <img
            src="/assets/branding/finora-logo-compact.png"
            alt="Finora"
            className="h-full w-full object-contain"
          />
        </div>
        <span
          className={`text-base font-extrabold tracking-tight ${
            onDarkSurface ? "text-white" : "text-[#071B49]"
          }`}
        >
          FIN<span className="text-[#00C9F5]">O</span>
          <span className="text-[#F5B928]">₹</span>A
        </span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center rounded-2xl transition-all ${
        onDarkSurface
          ? "bg-[#F4F8FF]/95 px-3 py-1.5 ring-1 ring-[#00C9F5]/30 shadow-[0_6px_22px_rgba(0,201,245,0.16)]"
          : "px-1 py-0.5"
      } ${className}`}
    >
      <img
        src="/assets/branding/finora-logo-full.png"
        alt="Finora — AI Wealth Intelligence"
        className="h-11 w-auto max-w-[210px] object-contain select-none"
      />
    </div>
  );
}
