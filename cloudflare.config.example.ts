// Cloudflare CLI (cf) configuration template
// Copy this file to `cloudflare.config.ts` (gitignored) and fill in your own D1 ID and domain.
export default {
  name: "safari-homepage",
  main: "./worker/src/index.js",
  compatibility_date: "2026-12-23",
  assets: {
    directory: "./dist",
    binding: "ASSETS",
    run_worker_first: true,
    html_handling: "none",
    not_found_handling: "none",
  },
  d1_databases: [
    {
      binding: "DB",
      database_name: "safari-homepage-db",
      database_id: "<YOUR_D1_DATABASE_ID>",
      migrations_dir: "./migrations",
    },
  ],
  observability: {
    enabled: true,
    logs: {
      enabled: true,
      invocation_logs: true,
      persist: true,
    },
    traces: {
      enabled: true,
      persist: true,
    },
  },
  routes: [
    {
      pattern: "home.example.com",
      custom_domain: true,
    },
  ],
};
