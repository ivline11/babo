import { defineConfig, devices } from "@playwright/test";

// E2E runs against its own production build (.next-e2e, port 3100) so it never touches a running `pnpm dev`.
const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: `http://localhost:${PORT}`, ...devices["Pixel 7"] },
  webServer: {
    command: `NEXT_DIST_DIR=.next-e2e pnpm build && NEXT_DIST_DIR=.next-e2e pnpm start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    // Never write test shares/analytics into the real Supabase (they polluted the Meet Map once).
    // Process env wins over .env.local in Next, so empty values switch the DB off for this server only.
    // ODsay too: its 1,000 calls a day are shared with the live site, and with the DB off these runs escaped our daily
    // counter. A day of test runs used the quota up and bus routes vanished from production (2026-12-08).
    env: { NEXT_PUBLIC_SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "", ODSAY_API_KEY: "" },
    timeout: 240_000,
  },
});
