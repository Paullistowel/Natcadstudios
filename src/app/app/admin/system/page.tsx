import { db } from "@/lib/db";
import { emailConfigured } from "@/lib/email";
import { storageLocation } from "@/lib/storage/driver";
import { requireRolePage } from "@/lib/workspace/guards";
import { Body, Dl, Empty, Facts, fmtDate, PageHeader, Section, Tag, tbl } from "@/components/app/ui";

export const metadata = { title: "System" };
export const dynamic = "force-dynamic";

const HEALTHY_MS = 30_000;

async function engineHealth(): Promise<{ ok: boolean; status?: number; body?: unknown; error?: string; ms: number; url: string | null }> {
  const base = process.env.ENGINE_URL;
  const t0 = Date.now();
  if (!base) return { ok: false, error: "ENGINE_URL is not set", ms: 0, url: null };
  const url = `${base.replace(/\/$/, "")}/health`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000), cache: "no-store" });
    const text = await res.text();
    let body: unknown = text.slice(0, 2000);
    try {
      body = JSON.parse(text);
    } catch {}
    return { ok: res.ok, status: res.status, body, ms: Date.now() - t0, url };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? (e.name === "TimeoutError" ? "timed out after 3 s" : e.message) : String(e), ms: Date.now() - t0, url };
  }
}

export default async function SystemPage() {
  await requireRolePage(["ADMIN"]);
  const [workers, revisionGroups, jobGroups, outbox, outboxGroups, health] = await Promise.all([
    db.workerHeartbeat.findMany({ orderBy: { lastSeenAt: "desc" } }),
    db.modelRevision.groupBy({ by: ["status"], _count: true }),
    db.simulationJob.groupBy({ by: ["status"], _count: true }),
    db.emailOutbox.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    db.emailOutbox.groupBy({ by: ["status"], _count: true }),
    engineHealth(),
  ]);
  const now = Date.now();
  const healthyWorkers = workers.filter((w) => now - w.lastSeenAt.getTime() < HEALTHY_MS).length;
  const n = (g: { status: string; _count: number }[], s: string) => g.find((x) => x.status === s)?._count ?? 0;
  const smtp = emailConfigured();

  const integrations: { name: string; state: "configured" | "missing" | "not implemented" | "planned"; detail: string }[] = [
    { name: "PostgreSQL", state: process.env.DATABASE_URL ? "configured" : "missing", detail: "Connected" },
    { name: "Sessions", state: process.env.SESSION_SECRET ? "configured" : "missing", detail: "Session tokens are stored hashed" },
    { name: "File signing", state: process.env.FILE_SIGNING_SECRET ? "configured" : "missing", detail: "Emailed download links" },
    { name: "SMTP", state: smtp ? "configured" : "missing", detail: smtp ? `Sending as ${process.env.MAIL_FROM ?? "(MAIL_FROM unset)"}` : "Emails are recorded, not delivered. Share invite links manually." },
    { name: "Engine API", state: process.env.ENGINE_URL ? "configured" : "missing", detail: process.env.ENGINE_URL ?? "Not set" },
    { name: "Public URL", state: process.env.APP_URL ? "configured" : "missing", detail: `${process.env.APP_URL ?? "http://localhost:3000 (default)"}` },
    { name: "Storage", state: (process.env.STORAGE_DRIVER || "local") === "local" ? "configured" : "not implemented", detail: `${process.env.STORAGE_DRIVER || "local"}, ${storageLocation()}` },
    { name: "CFD and motion", state: "planned", detail: "The engine runs static, thermal and modal studies only" },
  ];

  const STATE = { configured: "ok", missing: "bad", "not implemented": "warn", planned: "neutral" } as const;
  const queues = [
    { name: "Model revisions", g: revisionGroups, states: ["UPLOADED", "PROCESSING", "READY", "FAILED", ""] },
    { name: "Simulation jobs", g: jobGroups, states: ["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "CANCELLED"] },
  ];

  return (
    <>
      <PageHeader crumbs={[{ label: "Workspace", href: "/app" }, { label: "System" }]} title="System">
        <Facts
          className="mt-8"
          items={[
            ["Engine", health.ok ? <Tag key="e" tone="ok">{`Reachable, ${health.ms} ms`}</Tag> : <Tag key="e" tone="bad">Unreachable</Tag>],
            ["Workers", <Tag key="w" tone={healthyWorkers ? "ok" : "bad"}>{`${healthyWorkers} running`}</Tag>],
            ["Email", <Tag key="m" tone={smtp ? "ok" : "warn"}>{smtp ? "Delivering" : "Recorded only"}</Tag>],
            ["Storage", process.env.STORAGE_DRIVER || "local"],
          ]}
        />
      </PageHeader>
      <Body>
        <Section title="Queues">
          <div className={tbl.wrap}>
            <table className={tbl.stack}>
              <thead><tr><th className={tbl.th}>Queue</th>{["Waiting", "Running", "Completed", "Failed", "Cancelled"].map((h) => <th key={h} className={`${tbl.th} text-right`}>{h}</th>)}</tr></thead>
              <tbody>
                {queues.map((x) => (
                  <tr key={x.name}>
                    <td className={`${tbl.td} font-medium`}>{x.name}</td>
                    {x.states.map((st, i) => {
                      const v = st ? n(x.g, st) : null;
                      return <td key={i} className={`${tbl.td} tabular-nums md:text-right ${i === 3 && v ? "text-bad!" : v ? "" : "text-studio-mute!"}`} data-blank={v === null || undefined} data-label={["Waiting", "Running", "Completed", "Failed", "Cancelled"][i]}>{v ?? "—"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title="Workers">
          {workers.length === 0 ? (
            <Empty>No worker is running. Jobs and model revisions stay queued until one starts.</Empty>
          ) : (
            <div className={tbl.wrap}>
              <table className={tbl.stack}>
                <thead><tr><th className={tbl.th}>Worker</th><th className={tbl.th}>State</th><th className={tbl.th}>Last seen</th><th className={tbl.th}>Started</th><th className={tbl.th}>Current job</th><th className={tbl.th}>Capabilities</th></tr></thead>
                <tbody>
                  {workers.map((w) => {
                    const age = now - w.lastSeenAt.getTime();
                    const caps = w.capabilities as { mesher?: string; solvers?: unknown[] } | null;
                    const solvers = (caps?.solvers ?? []).map((x) => {
                      if (typeof x === "string") return x;
                      const o = (x ?? {}) as Record<string, unknown>;
                      return [o.name ?? o.id ?? o.key, o.version].filter(Boolean).join(" ") || "solver";
                    });
                    return (
                      <tr key={w.workerId}>
                        <td className={`${tbl.td} font-mono text-[12.5px]`}>{w.workerId}<span className="mt-0.5 block text-studio-mute">{w.host}</span></td>
                        <td className={tbl.td} data-label="State">{age < HEALTHY_MS ? <Tag tone="ok">Healthy</Tag> : <Tag tone="bad">Stale</Tag>}</td>
                        <td className={tbl.td} data-label="Last seen">{Math.round(age / 1000)} s ago</td>
                        <td className={tbl.td} data-label="Started">{fmtDate(w.startedAt, true)}</td>
                        <td className={`${tbl.td} font-mono text-[12.5px]`} data-label="Current job">{w.currentJobId?.slice(0, 10) ?? <span className="font-sans text-studio-mute">Idle</span>}</td>
                        <td className={`${tbl.td} max-w-xs text-[12.5px] text-studio-mute`} data-full data-label="Capabilities">{[caps?.mesher, ...solvers].filter(Boolean).join(", ") || "Not reported"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section title="Engine" aside={health.url ? <span className="font-mono text-[12.5px]">{health.url}</span> : undefined}>
          {health.ok ? (
            <details>
              <summary className="cursor-pointer text-[13px] text-studio-mute max-md:min-h-11">HTTP {health.status} response</summary>
              <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-all bg-studio-raised p-3 font-mono text-[12px]">{JSON.stringify(health.body, null, 2)}</pre>
            </details>
          ) : (
            <p className="text-[13.5px] text-bad">{health.error ?? `HTTP ${health.status}`}</p>
          )}
        </Section>

        <Section title="Integrations">
          <Dl
            items={integrations.map((i) => [i.name, <span key={i.name} className="flex flex-wrap justify-between gap-x-6 gap-y-1"><span className="min-w-0 break-words text-studio-mute">{i.detail}</span><Tag tone={STATE[i.state]}>{i.state.charAt(0).toUpperCase() + i.state.slice(1)}</Tag></span>])}
          />
        </Section>

        <Section title="Email outbox" aside={outboxGroups.map((g) => `${g._count} ${g.status.replace(/_/g, " ").toLowerCase()}`).join(", ") || undefined}>
          {outbox.length === 0 ? (
            <Empty>No emails recorded.</Empty>
          ) : (
            <div className={tbl.wrap}>
              <table className={tbl.stack}>
                <thead><tr><th className={tbl.th}>Subject</th><th className={tbl.th}>To</th><th className={tbl.th}>Status</th><th className={`${tbl.th} md:text-right`}>Time</th></tr></thead>
                <tbody>
                  {outbox.map((m) => (
                    <tr key={m.id}>
                      <td className={`${tbl.td} font-medium`}>{m.subject}</td>
                      <td className={`${tbl.td} break-all`} data-label="To">{m.to}</td>
                      <td className={tbl.td} data-label="Status"><Tag tone={m.status === "SENT" ? "ok" : m.status === "FAILED" ? "bad" : "warn"}>{m.status === "SKIPPED_NOT_CONFIGURED" ? "Not sent" : m.status}</Tag>{m.error && <span className="mt-0.5 block text-[12.5px] text-bad">{m.error.slice(0, 120)}</span>}</td>
                      <td className={`${tbl.td} whitespace-nowrap md:text-right`} data-label="Time">{fmtDate(m.createdAt, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </Body>
    </>
  );
}
