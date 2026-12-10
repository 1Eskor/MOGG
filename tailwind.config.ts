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
        arcade: {
          bg: "#0B0719",
          surface: "#140E2A",
          elevated: "#1C1438",
          border: "#2A1F4D",
          primary: "#8B5CF6",
          accent: "#D946EF",
          cyan: "#22D3EE",
          emerald: "#10B981",
          amber: "#F59E0B",
          danger: "#EF4444",
          muted: "#9489B8",
        },
      },
      backgroundImage: {
        "arcade-glow":
          "radial-gradient(ellipse at top, rgba(139, 92, 246, 0.22), transparent 60%)",
        "arcade-cta":
          "linear-gradient(135deg, #8B5CF6 0%, #C026D3 55%, #EC4899 100%)",
      },
      boxShadow: {
        neon: "0 0 24px -4px rgba(139, 92, 246, 0.45)",
        "neon-pink": "0 0 28px -4px rgba(217, 70, 239, 0.45)",
      },
    },
  },
  plugins: [],
};

export default config;
