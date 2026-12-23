import type { MetadataRoute } from "next";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  const now = new Date();
  const fixed = ["", "/services", "/industries", "/work", "/process", "/about", "/commission", "/studio", "/privacy"].map((p) => ({
    url: `${base}${p}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: p === "" ? 1 : 0.7,
  }));
  try {
    const [services, industries, work] = await Promise.all([
      db.service.findMany({ where: { published: true }, select: { slug: true, updatedAt: true } }),
      db.industry.findMany({ where: { published: true }, select: { slug: true, updatedAt: true } }),
      db.portfolioProject.findMany({ where: { published: true }, select: { slug: true, updatedAt: true } }),
    ]);
    return [
      ...fixed,
      ...services.map((s) => ({ url: `${base}/services/${s.slug}`, lastModified: s.updatedAt, priority: 0.6 })),
      ...industries.map((s) => ({ url: `${base}/industries/${s.slug}`, lastModified: s.updatedAt, priority: 0.6 })),
      ...work.map((s) => ({ url: `${base}/work/${s.slug}`, lastModified: s.updatedAt, priority: 0.6 })),
    ];
  } catch {
    return fixed;
  }
}
