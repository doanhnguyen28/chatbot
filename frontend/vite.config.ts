import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    // Cho phép HMR websocket đi qua Nginx gateway (cổng 80)
    hmr: { clientPort: 80 },
  },
});
