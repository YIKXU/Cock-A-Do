import type { PGlite } from "@electric-sql/pglite";

const migrationFiles = import.meta.glob<string>(
  "../supabase/migrations/*.sql",
  { query: "?raw", import: "default", eager: true },
);

export const orderedMigrations = Object.entries(migrationFiles)
  .map(([path, sql]) => ({
    name: path.split("/").pop() ?? path,
    sql,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const mockAuthSql = `create schema auth;
  create role anon; create role authenticated;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`;

export async function applyLocalMigrations(db: PGlite): Promise<void> {
  const authCheck = await db.query<{ exists: number }>(
    "select 1 as exists from pg_namespace where nspname = 'auth'",
  );
  if (authCheck.rows.length === 0) {
    await db.exec(mockAuthSql);
  }
  // Supabase supplies this role. The browser-local Postgres needs its equivalent.
  await db.exec(
    "do $$ begin if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role; end if; end $$;",
  );

  await db.exec(`
    create schema if not exists _local_migrations;
    create table if not exists _local_migrations.applied (
      name text primary key,
      applied_at timestamptz not null default now()
    );
  `);

  const existingWorkspaces = await db.query<{ name: string | null }>(
    "select to_regclass('public.workspaces')::text as name",
  );
  const appliedRows = await db.query<{ name: string }>(
    "select name from _local_migrations.applied",
  );
  const applied = new Set(appliedRows.rows.map((r) => r.name));

  if (existingWorkspaces.rows[0]?.name && applied.size === 0) {
    await db.query(
      "insert into _local_migrations.applied(name) values ('001_workspace.sql') on conflict do nothing",
    );
    applied.add("001_workspace.sql");
  }

  for (const migration of orderedMigrations) {
    if (!applied.has(migration.name)) {
      await db.exec(migration.sql);
      await db.query(
        "insert into _local_migrations.applied(name) values ($1)",
        [migration.name],
      );
    }
  }
}
