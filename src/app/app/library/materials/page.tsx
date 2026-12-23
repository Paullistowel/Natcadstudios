import { db } from "@/lib/db";
import { requireUserPage } from "@/lib/auth/session";
import { fmtNum } from "@/lib/models/types";
import { Body, Empty, Notice, PageHeader, tbl } from "@/components/app/ui";
import { LibraryNav } from "@/components/library/subnav";

export const metadata = { title: "Materials" };
export const dynamic = "force-dynamic";

const CATEGORY: Record<string, string> = { METAL: "Metal", POLYMER: "Polymer", COMPOSITE: "Composite", CERAMIC: "Ceramic", OTHER: "Other" };

export default async function MaterialsPage() {
  await requireUserPage();
  const materials = await db.material.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] });
  const num = `${tbl.td} ${tbl.num} max-md:text-left!`;
  const numTh = `${tbl.th} text-right`;

  return (
    <>
      <PageHeader crumbs={[{ label: "Workspace", href: "/app" }, { label: "Library", href: "/app/library" }, { label: "Materials" }]} title="Materials" count={materials.length}>
        <LibraryNav active="materials" />
      </PageHeader>
      <Body className="space-y-8">
        <Notice tone="warn">Typical handbook values for preliminary analysis. Not certified material data.</Notice>
        {materials.length === 0 ? (
          <Empty>No materials yet.</Empty>
        ) : (
          <div className={tbl.wrap}>
            <table className={tbl.stack}>
              <thead>
                <tr>
                  <th className={tbl.th}>Material</th>
                  <th className={tbl.th}>Category</th>
                  <th className={numTh}>E, MPa</th>
                  <th className={numTh}>ν</th>
                  <th className={numTh}>ρ, kg/m³</th>
                  <th className={numTh}>Yield, MPa</th>
                  <th className={numTh}>UTS, MPa</th>
                  <th className={numTh}>k, W/m·K</th>
                  <th className={tbl.th}>Source</th>
                </tr>
              </thead>
              <tbody>
                {materials.map((m) => (
                  <tr key={m.id}>
                    <td className={`${tbl.td} font-medium`} title={m.notes ?? undefined}>{m.name}</td>
                    <td className={tbl.td} data-label="Category">{CATEGORY[m.category] ?? m.category}</td>
                    <td className={num} data-label="E, MPa">{fmtNum(m.youngsModulusMpa, 4)}</td>
                    <td className={num} data-label="ν">{fmtNum(m.poissonRatio, 3)}</td>
                    <td className={num} data-label="ρ, kg/m³">{fmtNum(m.densityKgM3, 4)}</td>
                    <td className={num} data-label="Yield, MPa">{fmtNum(m.yieldStrengthMpa, 4)}</td>
                    <td className={num} data-label="UTS, MPa">{fmtNum(m.ultimateStrengthMpa, 4)}</td>
                    <td className={num} data-label="k, W/m·K">{fmtNum(m.thermalConductivity, 3)}</td>
                    <td className={`${tbl.td} max-w-[17rem] text-[12.5px] text-studio-mute`} data-full data-label="Source">{m.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Body>
    </>
  );
}
