import { useTheme } from "../context/ThemeContext";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
      title={`Switch to ${isDark ? "light" : "dark"} theme`}
      className="inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-200 border"
      style={{
        background: isDark ? "rgba(8, 123, 238, 0.16)" : "rgba(7, 27, 73, 0.06)",
        borderColor: isDark ? "rgba(0, 201, 245, 0.32)" : "rgba(7, 87, 200, 0.22)",
        color: isDark ? "#8DEEFF" : "#071B49",
      }}
    >
      <span aria-hidden="true" className="text-sm leading-none">
        {isDark ? "☀️" : "🌙"}
      </span>
      {!compact && <span>{isDark ? "Light" : "Dark"}</span>}
    </button>
  );
}
