import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { canViewModel } from "@/lib/auth/permissions";
import { loadStudioData } from "@/lib/models/studio-data";
import { findModel } from "@/content/models";
import { StudioShell } from "@/components/studio/studio-shell";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ modelSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { modelSlug } = await params;
  const user = await getCurrentUser();
  const model = await db.model.findUnique({ where: { slug: modelSlug } });
  if (!model || !(await canViewModel(user, model))) return { title: "Model not found", robots: { index: false } };
  return { title: model.name, robots: model.visibility === "PUBLIC" ? undefined : { index: false } };
}

export default async function StudioModelPage({ params, searchParams }: Props) {
  const { modelSlug } = await params;
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const user = await getCurrentUser();
  const model = await db.model.findUnique({ where: { slug: modelSlug } });
  // 404 (not 403) for models the visitor may not see — no existence leak.
  if (!model) notFound();
  const data = await loadStudioData(user, model, { rev: one(sp.rev), mode: one(sp.mode), job: one(sp.job) });
  if (!data) notFound();
  return <StudioShell data={data} partNumber={findModel(modelSlug)?.partNumber ?? null} />;
}
