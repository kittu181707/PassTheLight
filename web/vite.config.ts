import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import ssl from "@vitejs/plugin-basic-ssl";
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwind(), mode === "https" && ssl()],
}));
