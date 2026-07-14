/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#14181C",        // chữ chính
        paper: "#F6F7F5",      // nền app
        surface: "#FFFFFF",    // nền card
        line: "#E2E5E0",       // viền
        brand: {
          DEFAULT: "#0E6B63", // xanh petrol — màu thương hiệu
          dark: "#0A514B",
          soft: "#E3F0EE",
        },
        muted: "#6B7280",
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
