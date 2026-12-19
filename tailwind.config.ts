import type { Config } from "tailwindcss";

/**
 * Tactile Neo-Bento Design System Tokens for HisaabFlow.
 * Primary Tailwind v4 theme variables live in src/app/globals.css (@theme inline);
 * this file mirrors the canonical token palette for reference and tooling compatibility.
 */
const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#FAF8F4",
        surface: "#FFFFFF",
        ink: "#141413",
        mint: {
          DEFAULT: "#B4F461",
          strong: "#16A34A",
        },
        coral: {
          DEFAULT: "#FF5C35",
          dark: "#D93D18",
        },
        cobalt: {
          DEFAULT: "#3B5BFF",
          dark: "#2644DB",
        },
        amberPop: {
          DEFAULT: "#F59E0B",
          soft: "#FEF3C7",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        bento: "3px 3px 0px #141413",
        "bento-sm": "2px 2px 0px #141413",
        "bento-pressed": "1px 1px 0px #141413",
      },
      borderWidth: {
        "1.5": "1.5px",
      },
    },
  },
  plugins: [],
};

export default config;
