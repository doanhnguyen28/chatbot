/** @type {import('tailwindcss').Config} */
// Bảng màu trung tính kiểu ChatGPT, điều khiển bằng biến CSS trong index.css
// -> cùng một tên token dùng được cho cả sáng lẫn tối (class "dark" trên <html>)
const withVar = (name) => `rgb(var(${name}) / <alpha-value>)`;

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: withVar("--c-ink"),           // chữ chính
        paper: withVar("--c-paper"),       // nền khung chat
        surface: withVar("--c-surface"),   // nền card / ô nhập
        line: withVar("--c-line"),         // viền
        muted: withVar("--c-muted"),       // chữ phụ
        sidebar: withVar("--c-sidebar"),   // nền sidebar
        brand: {
          DEFAULT: withVar("--c-brand"),   // nút chính (đen ở sáng, trắng ở tối)
          dark: withVar("--c-brand-dark"),
          soft: withVar("--c-brand-soft"), // nền hover / bong bóng user
          fg: withVar("--c-brand-fg"),     // chữ trên nền brand
        },
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
