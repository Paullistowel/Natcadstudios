import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/app", "/api", "/login", "/activate", "/commission/submitted", "/commission/status"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
