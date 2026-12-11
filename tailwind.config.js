/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        card: "var(--card)",
        foreground: "var(--foreground)",
        primary: "var(--primary)",
        stage: {
          bg: "#080808",
          card: "#151515",
          elevated: "#1C1A17",
          gold: "#D4AF37",
          goldLight: "#F3E5AB",
          red: "#E50914",
        },
      },
      fontFamily: {
        display: ['"Bebas Neue"', "sans-serif"],
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      boxShadow: {
        gold: "0 0 32px -6px rgba(212, 175, 55, 0.45)",
        red: "0 0 32px -6px rgba(229, 9, 20, 0.45)",
      },
    },
  },
  plugins: [],
};
