import type { ModuleName, Role, UserStatus } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import type { MembershipInput } from "@/modules/users/service";
import { createUser, listUsers } from "@/modules/users/service";
import { createUserRules, listUsersRules } from "@/modules/users/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{
    module?: ModuleName;
    role?: Role;
    status?: UserStatus;
    q?: string;
    page?: number;
    limit?: number;
  }>(req, listUsersRules);

  const result = await listUsers(actor, filters);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{
    name: string;
    email: string;
    memberships: MembershipInput[];
    isDeveloper?: boolean;
    teamId?: string | null;
  }>(req, createUserRules);

  const created = await createUser(actor, input);
  return json(created, { status: 201 });
});
