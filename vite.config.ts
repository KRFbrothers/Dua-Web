/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  // Production build mein koi API key kabhi nahi jaani chahiye.
  if (mode === "production" && env.VITE_DEV_API_KEY) {
    throw new Error(
      "VITE_DEV_API_KEY production build mein set hai. Ise hatao: browser bundle mein key sabko dikh jaati hai.",
    );
  }
  return {
    plugins: [react(), tailwindcss()],
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
    },
  };
});
