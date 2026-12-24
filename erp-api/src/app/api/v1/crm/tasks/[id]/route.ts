import type { Priority, TaskStatus } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { deleteTask, updateTask } from "@/modules/crm/tasks";
import { taskIdRules, updateTaskRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{
    title?: string;
    description?: string | null;
    status?: TaskStatus;
    priority?: Priority;
    dueAt?: string | null;
    assigneeId?: string;
  }>(req, updateTaskRules, params);

  return json(await updateTask(actor, params.id, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, taskIdRules, params);
  return json(await deleteTask(actor, params.id));
});
