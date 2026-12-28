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

function localSuggestDevPlugin(): Plugin {
  const formatStars = (n: unknown) => {
    const num = Number(n || 0);
    return num >= 1000 ? `${(num / 1000).toFixed(num >= 10000 ? 0 : 1)}k` : String(num);
  };

  return {
    name: "local-suggest-dev-proxy",
    configureServer(server) {
      server.middlewares.use("/api/suggest", async (req, res) => {
        const parsed = new URL(req.url || "/", "http://localhost");
        const engine = (parsed.searchParams.get("engine") || "google").toLowerCase();
        const q = (parsed.searchParams.get("q") || "").trim().slice(0, 120);
        const lang = (parsed.searchParams.get("hl") || "zh-CN").trim() || "zh-CN";

        res.setHeader("Content-Type", "application/json; charset=utf-8");
        if (!q || (engine !== "google" && engine !== "baidu" && engine !== "github")) {
          res.end(JSON.stringify({ engine, query: q, items: [] }));
          return;
        }

        let items: Array<Record<string, string>> = [];
        try {
          if (engine === "google") {
            const upstream = await fetch(
              `https://suggestqueries.google.com/complete/search?client=firefox&hl=${encodeURIComponent(lang)}&q=${encodeURIComponent(q)}`,
              { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(3000) }
            );
            if (upstream.ok) {
              const data = (await upstream.json()) as unknown[];
              const raw = Array.isArray(data?.[1]) ? (data[1] as unknown[]) : [];
              items = raw
                .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
                .slice(0, 6)
                .map((text) => ({
                  kind: "suggest",
                  text: text.trim(),
                  url: `https://www.google.com/search?q=${encodeURIComponent(text.trim())}`,
                }));
            }
          } else if (engine === "baidu") {
            const upstream = await fetch(
              `https://www.baidu.com/sugrec?prod=pc&wd=${encodeURIComponent(q)}`,
              { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(3000) }
            );
            if (upstream.ok) {
              const data = (await upstream.json()) as { g?: Array<{ q?: string }> };
              const raw = Array.isArray(data?.g) ? data.g : [];
              items = raw
                .map((e) => (typeof e?.q === "string" ? e.q.trim() : ""))
                .filter(Boolean)
                .slice(0, 6)
                .map((text) => ({
                  kind: "suggest",
                  text,
                  url: `https://www.baidu.com/s?wd=${encodeURIComponent(text)}`,
                }));
            }
          } else if (engine === "github") {
            const upstream = await fetch(
              `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&per_page=5&sort=stars`,
              {
                headers: {
                  "User-Agent": "LiquidStartpage/2.0",
                  Accept: "application/vnd.github+json",
                },
                signal: AbortSignal.timeout(3500),
              }
            );
            if (upstream.ok) {
              const data = (await upstream.json()) as {
                items?: Array<{
                  full_name?: string;
                  html_url?: string;
                  description?: string;
                  stargazers_count?: number;
                }>;
              };
              items = (data?.items ?? [])
                .filter((r) => r.full_name && r.html_url)
                .slice(0, 5)
                .map((r) => ({
                  kind: "repo",
                  text: r.full_name!,
                  url: r.html_url!,
                  subtitle: typeof r.description === "string" ? r.description.slice(0, 120) : "",
                  meta: `★ ${formatStars(r.stargazers_count)}`,
                }));
            }
          }
        } catch {
          // graceful empty fallback
        }

        res.end(JSON.stringify({ engine, query: q, items }));
      });
    },
  };
}

export default defineConfig({
  base: isEdgeBuild ? "./" : "/",
  plugins: [react(), tailwindcss(), edgeExtensionPlugin(), localSuggestDevPlugin()],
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
