import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getPgPool } from "./pg";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient(): PrismaClient {
  const adapter = new PrismaPg(getPgPool());
  return new PrismaClient({ adapter });
}

/**
 * Lazily constructed so that importing a route module during `next build` does
 * not require a reachable database or a populated environment.
 */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = globalForPrisma.prisma ?? createClient();
    globalForPrisma.prisma = client;

    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
