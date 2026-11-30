import { useTheme } from "../context/ThemeContext";

interface FinoraBrandLogoProps {
  size?: "sm" | "md" | "lg";
  surface?: "auto" | "dark" | "light";
  className?: string;
}

/**
 * Official Finora Brand Logo component.
 * Always renders the complete supplied finora-logo-full.png artwork
 * with exact aspect ratio and zero duplicate HTML wordmark text.
 */
export function FinoraBrandLogo({
  size = "md",
  surface = "auto",
  className = "",
}: FinoraBrandLogoProps) {
  const { isDark } = useTheme();
  const onDarkSurface = surface === "dark" || (surface === "auto" && isDark);

  const heightClass =
    size === "sm"
      ? "h-8 sm:h-9 w-auto"
      : size === "lg"
        ? "h-12 w-auto"
        : "h-10 sm:h-11 w-auto";

  return (
    <div
      className={`inline-flex items-center shrink-0 rounded-2xl transition-all duration-200 ${
        onDarkSurface
          ? "bg-[#F4F8FF]/95 px-2.5 py-1.5 ring-1 ring-[#00C9F5]/35 shadow-[0_6px_22px_rgba(0,201,245,0.18)]"
          : "px-1 py-0.5"
      } ${className}`}
    >
      <img
        src="/assets/branding/finora-logo-full.png"
        alt="Finora"
        className={`${heightClass} object-contain select-none`}
      />
    </div>
  );
}
