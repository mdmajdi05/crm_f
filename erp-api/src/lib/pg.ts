import { Pool } from "pg";
import { getEnv } from "./env";

const globalForPg = globalThis as unknown as { pgPool?: Pool };

/**
 * Single connection pool shared by Prisma and the rate limiter.
 *
 * DATABASE_POOL_MAX can cap the pool size. The Prisma Postgres dev proxy
 * multiplexes client sockets onto one server session, so set it to 1 there to
 * keep concurrent queries from clobbering each other's unnamed statements.
 * Leave it unset for a regular PostgreSQL server.
 *
 * Hosted Postgres (Neon, Supabase, ...) closes idle sockets when the database
 * scales to zero or the pooler recycles a backend. Keeping the pool's idle
 * timeout well below that cutoff, plus TCP keepalive, stops Prisma from
 * checking out a socket the server has already dropped. Timeouts also make
 * sure a stuck connection fails with a clear error instead of hanging the
 * request forever.
 */
export function getPgPool(): Pool {
  if (globalForPg.pgPool) return globalForPg.pgPool;

  const rawMax = process.env.DATABASE_POOL_MAX?.trim();
  const parsed = rawMax ? Number(rawMax) : Number.NaN;
  const max = Number.isInteger(parsed) && parsed > 0 ? parsed : 10;

  const pool = new Pool({
    connectionString: getEnv().DATABASE_URL,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    query_timeout: 30_000,
    statement_timeout: 25_000,
  });
  pool.on("error", (error) => {
    console.error("[db] postgres pool error", error);
  });

  globalForPg.pgPool = pool;
  return pool;
}
