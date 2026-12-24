import type { Priority, TaskStatus } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createTask, listTasks } from "@/modules/crm/tasks";
import { createTaskRules, taskListRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{
    status?: TaskStatus;
    assigneeId?: string;
    q?: string;
    page?: number;
    limit?: number;
    sort?: string;
    order?: "asc" | "desc";
  }>(req, taskListRules);

  const result = await listTasks(actor, filters);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{
    title: string;
    description?: string | null;
    assigneeId: string;
    dueAt?: string | null;
    priority?: Priority;
    emailId?: string | null;
  }>(req, createTaskRules);

  return json(await createTask(actor, input), { status: 201 });
});
