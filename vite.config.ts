import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

const isEdgeBuild = process.env.BUILD_TARGET === "edge";

function edgeExtensionPlugin(): Plugin {
  return {
    name: "edge-mv3-extension",
    transformIndexHtml(html) {
      if (!isEdgeBuild) return html;
      // Remove web-app manifest link so MV3 extension manifest.json is unambiguous
      return html.replace(/\s*<link rel="manifest" href="\/manifest\.json"\s*\/?>\s*/i, "\n");
    },
    closeBundle() {
      if (!isEdgeBuild) return;
      const root = import.meta.dirname;
      const outDir = path.resolve(root, "dist-edge");

      // Copy MV3 manifest, extension icons, and external CSP-safe theme bootstrap script
      fs.copyFileSync(
        path.resolve(root, "extension/manifest.json"),
        path.resolve(outDir, "manifest.json")
      );
      fs.copyFileSync(
        path.resolve(root, "static/init-theme.js"),
        path.resolve(outDir, "init-theme.js")
      );
      fs.cpSync(
        path.resolve(root, "extension/icons"),
        path.resolve(outDir, "icons"),
        { recursive: true }
      );
    },
  };
}

export default defineConfig({
  base: isEdgeBuild ? "./" : "/",
  plugins: [react(), tailwindcss(), edgeExtensionPlugin()],
  publicDir: isEdgeBuild ? false : "static",
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  build: {
    outDir: isEdgeBuild ? "dist-edge" : "dist",
    emptyOutDir: true,
    target: "es2022",
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "vendor-react",
              test: /node_modules\/(react|react-dom|scheduler)\//,
              priority: 30,
            },
            {
              name: "vendor-ui",
              test: /node_modules\/(radix-ui|@radix-ui|@dnd-kit|lucide-react)\//,
              priority: 20,
            },
          ],
        },
      },
    },
  },
});
