import type { NextRequest } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./db";
import { getClientIp } from "./handler";

export interface AuditInput {
  actorId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  meta?: Record<string, unknown>;
}

/**
 * Writes an audit row. Auditing must never break the request, and callers must
 * never pass passwords, OTPs, tokens or email bodies in `meta`.
 */
export async function audit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId ?? null,
        meta: (input.meta ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  } catch (error) {
    console.error("[audit] write failed", input.action, input.entity, error);
  }
}

export function auditRequest(req: NextRequest, input: AuditInput): Promise<void> {
  return audit({ ...input, meta: { ...input.meta, ip: getClientIp(req) } });
}
