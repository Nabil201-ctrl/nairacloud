import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#000000",
        card: "#0D0D0D",
        surface: "#101010",
        border: "rgba(255,255,255,0.08)",
        "border-hover": "rgba(255,255,255,0.14)",
        text: "#F5F5F5",
        muted: "#8A8F98",
        faint: "#5C6169",
        accent: "#4ec9b0",
        "accent-hover": "#6dd3c0",
        "accent-fg": "#000000",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "0 0 80px rgba(78, 201, 176, 0.18)",
        card: "0 0 0 1px rgba(255,255,255,0.06), 0 24px 48px rgba(0,0,0,0.45)",
      },
      animation: {
        "fade-up": "fadeUp 0.7s ease-out both",
        float: "float 8s ease-in-out infinite",
        pulseGlow: "pulseGlow 4s ease-in-out infinite",
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(16px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-10px)" },
        },
        pulseGlow: {
          "0%, 100%": { opacity: "0.35" },
          "50%": { opacity: "0.6" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
