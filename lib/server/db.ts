import { Pool, type PoolClient } from "pg";

declare global {
  var __trivsPgPool: Pool | undefined;
}

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL is not configured.");
    this.name = "DatabaseNotConfiguredError";
  }
}

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

/**
 * Shared pg pool used by Better Auth and the saved-deck repository.
 * Created lazily so guest pages and the production build never need a database.
 */
export function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new DatabaseNotConfiguredError();
  if (!globalThis.__trivsPgPool) {
    globalThis.__trivsPgPool = new Pool({ connectionString, max: 5 });
  }
  return globalThis.__trivsPgPool;
}

export type Queryable = Pick<Pool, "query"> | PoolClient;

export async function withTransaction<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
