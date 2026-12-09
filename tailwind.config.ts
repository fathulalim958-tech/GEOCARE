import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        tactical: {
          canvas: "#0B1120",
          panel: "#111827",
          elevated: "#1E293B",
          border: "#566D92",
          subtle: "#1F2937",
          ink: "#F8FAFC",
          secondary: "#E2E8F0",
          muted: "#94A3B8",
          accent: "#34D399",
          accentDark: "#052E1E",
        },
        alert: {
          awasBg: "#4C0519",
          awasText: "#FECDD3",
          awasEdge: "#F43F5E",
          siagaBg: "#431407",
          siagaText: "#FED7AA",
          siagaEdge: "#FB923C",
          waspadaBg: "#422006",
          waspadaText: "#FEF08A",
          waspadaEdge: "#FACC15",
          normalBg: "#064E3B",
          normalText: "#A7F3D0",
          normalEdge: "#34D399",
        },
      },
      fontFamily: {
        sans: ["var(--font-plus-jakarta)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
