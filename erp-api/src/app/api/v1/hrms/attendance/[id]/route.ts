import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { deleteAttendance, updateAttendance } from "@/modules/hrms/attendance";
import { attendanceIdRules, updateAttendanceRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<Parameters<typeof updateAttendance>[2]>(
    req,
    updateAttendanceRules,
    params,
  );
  return json(await updateAttendance(actor, params.id, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, attendanceIdRules, params);
  return json(await deleteAttendance(actor, params.id));
});
