/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Shared light-theme tokens (spec 00/03).
        canvas: "#f7f7f8", // app background
        surface: "#ffffff", // panels / bars
        line: "#e4e4e7", // borders
        ink: "#18181b", // primary text
        muted: "#71717a", // secondary text
        accent: "#2563eb", // selection / UI accent
        // Per-class box colors live in src/lib/palette.ts (not Tailwind tokens).
        viewed: "#16a34a", // viewed dot (green)
        unviewed: "#a1a1aa", // unviewed dot (gray)
        attention: "#d97706", // unsaved (amber)
      },
    },
  },
  plugins: [],
};
