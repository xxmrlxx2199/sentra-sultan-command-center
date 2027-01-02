const TARGET_URL =
  process.env.SCHEDULER_TARGET_URL?.trim() || "http://app:3000/api/scheduler/sync";
const TOKEN = (process.env.SCHEDULER_API_TOKEN || "").trim();
const INITIAL_DELAY_MS = Math.max(
  1_000,
  Number(process.env.SCHEDULER_INITIAL_DELAY_MS || 15_000)
);
const INTERVAL_MS = Math.max(
  30_000,
  Number(process.env.SCHEDULER_INTERVAL_MS || 60 * 1000)
);

let stopped = false;
for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, () => {
    stopped = true;
    console.log(`[scheduler] Menerima ${sig}, berhenti.`);
    process.exit(0);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runTick() {
  if (!TOKEN || TOKEN.length < 16) {
    console.warn("[scheduler] SCHEDULER_API_TOKEN belum diisi (>= 16 karakter); menunggu.");
    return;
  }

  try {
    const res = await fetch(TARGET_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
      },
      body: "{}",
      signal: AbortSignal.timeout(180_000),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      console.error(`[scheduler] Sync HTTP ${res.status}: ${data?.error || "error"}`);
      return;
    }
    const totalMentions = data?.stats?.total ?? "?";
    if (data?.skipped) {
      console.log(`[scheduler] Dilewati (${data.reason || "cooldown"}), mentions=${totalMentions}`);
      return;
    }
    const s = data?.state?.lastSummary || {};
    console.log(
      `[scheduler] Selesai: crawl=${s.crawl?.ok ?? "skip"}, search=${s.socialSearch?.ran ? s.socialSearch?.summary : s.socialSearch?.skippedReason ?? "skip"}, reviews=${s.googleReviews?.ran ? s.googleReviews?.summary : s.googleReviews?.skippedReason ?? "skip"}, ai=${s.ai?.ran ? s.ai?.summary : s.ai?.skippedReason ?? "skip"}, mentions=${totalMentions}`
    );
  } catch (err) {
    console.error(
      "[scheduler] Gagal memanggil sync endpoint:",
      err instanceof Error ? err.message : err
    );
  }
}

async function main() {
  console.log(
    `[scheduler] Aktif -> ${TARGET_URL} (delay=${Math.round(INITIAL_DELAY_MS / 1000)}s, interval=${Math.round(INTERVAL_MS / 60_000)}m)`
  );
  await sleep(INITIAL_DELAY_MS);
  while (!stopped) {
    await runTick();
    if (stopped) break;
    await sleep(INTERVAL_MS);
  }
}

void main();
