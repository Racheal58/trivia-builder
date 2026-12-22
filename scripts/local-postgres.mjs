// Starts an isolated, throwaway PostgreSQL server for local development.
// Never point this at Neon or any shared database.
//
//   npm run db:local         -> postgres://trivs:trivs@localhost:54329/trivs
//
// Data lives in ./.local-postgres (git-ignored). Stop with Ctrl+C.
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";

const port = Number(process.env.LOCAL_PG_PORT ?? 54329);
const databaseDir = path.resolve(".local-postgres");
const fresh = !existsSync(databaseDir);

const pg = new EmbeddedPostgres({
  databaseDir,
  user: "trivs",
  password: "trivs",
  port,
  persistent: true,
  onLog: () => {},
});

if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase("trivs");

console.log(
  `Local PostgreSQL ready: postgres://trivs:trivs@localhost:${port}/trivs`,
);

const shutdown = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
setInterval(() => {}, 1 << 30);
