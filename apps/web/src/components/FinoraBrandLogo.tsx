import { useTheme } from "../context/ThemeContext";

interface FinoraBrandLogoProps {
  size?: "sm" | "md" | "lg";
  collapsed?: boolean;
  surface?: "auto" | "dark" | "light";
  className?: string;
}

/**
 * Official Finora Brand Logo component.
 * Renders finora-logo-full.png when expanded, or finora-logo-compact.png
 * when the desktop sidebar is collapsed.
 */
export function FinoraBrandLogo({
  size = "md",
  collapsed = false,
  surface = "auto",
  className = "",
}: FinoraBrandLogoProps) {
  const { isDark } = useTheme();
  const onDarkSurface = surface === "dark" || (surface === "auto" && isDark);

  if (collapsed) {
    return (
      <div className="inline-flex items-center justify-center rounded-xl bg-[#F4F8FF]/95 p-1.5 ring-1 ring-[#00C9F5]/35 shadow-sm">
        <img
          src="/assets/branding/finora-logo-compact.png"
          alt="Finora"
          className="h-7 w-7 object-contain select-none"
        />
      </div>
    );
  }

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
