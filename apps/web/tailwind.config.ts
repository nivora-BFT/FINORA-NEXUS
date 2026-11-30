import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        finora: {
          "deep-navy": "#06112F",
          navy: "#071B49",
          "navy-mid": "#0B2460",
          "royal-blue": "#0757C8",
          "electric-blue": "#087BEE",
          cyan: "#00C9F5",
          "light-cyan": "#8DEEFF",
          gold: "#F5B928",
          "light-gold": "#FFD86B",
          "soft-bg": "#F4F8FF",
          "muted-text": "#7183A8",
          emerald: "#10b981",
          "emerald-dark": "#059669",
          turquoise: "#00C9F5",
          "turquoise-dark": "#0891b2",
          blue: "#087BEE",
          "blue-electric": "#0757C8",
          violet: "#8b5cf6",
          "violet-luminous": "#7c3aed",
          "gold-sunshine": "#F5B928",
          "navy-light": "#0D2359",
          slate: "#7183A8",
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
        glass: "0 10px 34px rgba(6, 17, 47, 0.28)",
        "glass-lg": "0 18px 52px rgba(6, 17, 47, 0.36)",
        glow: "0 0 24px rgba(0, 201, 245, 0.24)",
        "glow-gold": "0 0 24px rgba(245, 185, 40, 0.24)",
        "glow-emerald": "0 0 20px rgba(16, 185, 129, 0.25)",
      },
      backgroundImage: {
        "gradient-finora":
          "linear-gradient(135deg, #0757C8 0%, #087BEE 40%, #00C9F5 75%, #F5B928 100%)",
        "gradient-dark":
          "linear-gradient(145deg, #06112F 0%, #071B49 55%, #0A2563 100%)",
        "gradient-sidebar":
          "linear-gradient(180deg, #06112F 0%, #071B49 60%, #081F54 100%)",
      },
      animation: {
        "gradient-shift": "gradientShift 8s ease infinite",
        "fade-in": "fadeIn 0.45s ease-out",
        "slide-up": "slideUp 0.45s ease-out",
        "robot-float": "robotFloat 3.6s ease-in-out infinite",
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
        robotFloat: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-7px)" },
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
