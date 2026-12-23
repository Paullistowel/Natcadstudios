import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handle } from "@/lib/http";
import { materialDTO } from "@/lib/models/dto";

/** GET /api/materials — the reference material library (typical handbook values; public reference data). */
export const GET = handle(async () => {
  const materials = await db.material.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] });
  return NextResponse.json({
    materials: materials.map(materialDTO),
    note: "Typical handbook values for preliminary analysis — not certified material data. Use supplier-certified data for design sign-off.",
  });
});
