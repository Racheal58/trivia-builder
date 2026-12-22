// Applies pending SQL files in db/migrations in order, once each.
//
//   npm run db:migrate                     (local / test databases only)
//   npm run db:migrate -- --confirm-remote (required for any non-local host)
//
// Reads DATABASE_URL from the environment or .env.local. Never prints it.
import { readdir, readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

function loadEnvLocal() {
  if (process.env.DATABASE_URL || !existsSync(".env.local")) return;
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*DATABASE_URL\s*=\s*(.*)\s*$/);
    if (match) process.env.DATABASE_URL = match[1].replace(/^["']|["']$/g, "");
  }
}

loadEnvLocal();
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const host = new URL(connectionString).hostname;
const isLocal = ["localhost", "127.0.0.1", "::1"].includes(host);
if (!isLocal && !process.argv.includes("--confirm-remote")) {
  console.error(
    `Refusing to migrate non-local host "${host}". Re-run with --confirm-remote once you are sure this is the intended database.`,
  );
  process.exit(1);
}

const dir = path.resolve("db/migrations");
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
const client = new pg.Client({ connectionString });
await client.connect();

try {
  await client.query(
    `create table if not exists "trivs_migrations" ("name" text primary key, "applied_at" timestamptz not null default now())`,
  );
  await client.query("select pg_advisory_lock(hashtext('trivs_migrations'))");
  const { rows } = await client.query(`select "name" from "trivs_migrations"`);
  const applied = new Set(rows.map((r) => r.name));

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(path.join(dir, file), "utf8");
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query(`insert into "trivs_migrations" ("name") values ($1)`, [file]);
      await client.query("commit");
      console.log(`applied ${file}`);
    } catch (err) {
      await client.query("rollback");
      throw new Error(`${file}: ${err.message}`);
    }
  }
  console.log("Migrations up to date.");
} finally {
  await client.end();
}
