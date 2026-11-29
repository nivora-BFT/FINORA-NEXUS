import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        finora: {
          emerald: "#10b981",
          "emerald-dark": "#059669",
          turquoise: "#06b6d4",
          "turquoise-dark": "#0891b2",
          blue: "#3b82f6",
          "blue-electric": "#2563eb",
          violet: "#8b5cf6",
          "violet-luminous": "#7c3aed",
          gold: "#f59e0b",
          "gold-sunshine": "#d97706",
          navy: "#0f172a",
          "navy-light": "#1e293b",
          "navy-mid": "#334155",
          slate: "#64748b",
          panel: "rgba(255, 255, 255, 0.75)",
          "panel-dark": "rgba(15, 23, 42, 0.85)",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "SF Pro Display",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
        mono: ["JetBrains Mono", "Fira Code", "monospace"],
      },
      boxShadow: {
        glass: "0 8px 32px rgba(0, 0, 0, 0.08)",
        "glass-lg": "0 16px 48px rgba(0, 0, 0, 0.12)",
        glow: "0 0 20px rgba(59, 130, 246, 0.3)",
        "glow-emerald": "0 0 20px rgba(16, 185, 129, 0.3)",
        "glow-violet": "0 0 20px rgba(139, 92, 246, 0.3)",
      },
      backgroundImage: {
        "gradient-finora":
          "linear-gradient(135deg, #10b981 0%, #06b6d4 25%, #3b82f6 50%, #8b5cf6 75%, #f59e0b 100%)",
        "gradient-dark":
          "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
        "gradient-card":
          "linear-gradient(135deg, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.7) 100%)",
        "gradient-sidebar":
          "linear-gradient(180deg, #0f172a 0%, #1e293b 100%)",
      },
      animation: {
        "gradient-shift": "gradientShift 8s ease infinite",
        "fade-in": "fadeIn 0.5s ease-out",
        "slide-up": "slideUp 0.5s ease-out",
      },
      keyframes: {
        gradientShift: {
          "0%, 100%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
        },
        fadeIn: {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        slideUp: {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
