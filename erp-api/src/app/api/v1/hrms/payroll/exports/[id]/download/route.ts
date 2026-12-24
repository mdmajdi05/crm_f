import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { getExport } from "@/modules/hrms/payroll";
import { exportIdRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, exportIdRules, params);
  const record = await getExport(actor, params.id);

  const mime =
    record.format === "XLSX"
      ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : "text/csv; charset=utf-8";
  const content = record.content ?? "";
  const body =
    record.format === "XLSX" ? Buffer.from(content, "base64") : Buffer.from(content, "utf8");

  return new NextResponse(new Uint8Array(body), {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename="${record.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
});
