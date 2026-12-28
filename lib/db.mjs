// Postgres: Neon on the site, PGlite (the same thing, in memory) for tests and on a PC without a database.
export const SCHEMA = `
create table if not exists users (id serial primary key, name text not null unique, shown text not null, pass text not null, recovery text not null,
  admin boolean not null default false, trusted boolean not null default false, banned boolean not null default false, about text not null default '', created timestamptz not null default now());
create table if not exists sessions (token text primary key, user_id int not null references users(id) on delete cascade, expires timestamptz not null);
create table if not exists apps (id text primary key, owner int references users(id) on delete set null, status text not null default 'draft',
  name text not null, subtitle text not null, developer text not null, category text not null, kind text not null default 'app', description text not null,
  link text not null default '', videos jsonb not null default '[]', icon text not null, cover text not null default '', shots jsonb not null default '[]',
  mod jsonb, parts jsonb not null default '[]', version text not null default '', hidden_by_admin boolean not null default false, created timestamptz not null default now(), updated timestamptz not null default now());
create table if not exists versions (id serial primary key, app text not null references apps(id) on delete cascade, version text not null, notes text not null default '',
  status text not null, reason text not null default '', url text not null, size int not null, sha256 text not null, risk text not null, found jsonb not null default '{}',
  downloads int not null default 0, created timestamptz not null default now(), unique (app, version));
create table if not exists images (name text primary key, data bytea not null, by_user int references users(id) on delete set null, created timestamptz not null default now());
create table if not exists stars (app text not null references apps(id) on delete cascade, user_id int not null references users(id) on delete cascade, n int not null check (n between 1 and 5), created timestamptz not null default now(), primary key (app, user_id));
create table if not exists comments (id serial primary key, app text not null references apps(id) on delete cascade, user_id int not null references users(id) on delete cascade,
  parent int references comments(id) on delete cascade, body text not null, version text not null default '', created timestamptz not null default now());
create index if not exists comments_app on comments (app, id);
create table if not exists reports (comment int not null references comments(id) on delete cascade, user_id int not null references users(id) on delete cascade, created timestamptz not null default now(), primary key (comment, user_id));
create table if not exists phones (id serial, token text primary key, user_id int references users(id) on delete cascade, code text unique, until timestamptz, web text unique,
  want_user int references users(id) on delete cascade, want_name text, yes boolean not null default false, fresh boolean not null default false, box text, since timestamptz not null default now(), last timestamptz);
create index if not exists phones_user on phones (user_id);
create table if not exists tests (id serial primary key, user_id int not null references users(id) on delete cascade, app text not null, name text not null, version text not null, risk text not null,
  size int not null, sha256 text not null, status text not null default 'sent', why text not null default '', data bytea, created timestamptz not null default now());
alter table users add column if not exists avatar text not null default '';
alter table users add column if not exists links jsonb not null default '{}';
alter table apps add column if not exists restart boolean not null default false;
create table if not exists days (app text not null references apps(id) on delete cascade, day date not null, n int not null, primary key (app, day));
create table if not exists news (id serial primary key, title text not null, body text not null, app text references apps(id) on delete set null, until timestamptz not null, created timestamptz not null default now());
alter table news add column if not exists info text not null default '';
alter table news add column if not exists cover text not null default '';
alter table news add column if not exists shots jsonb not null default '[]';
alter table news add column if not exists links jsonb not null default '[]';
create table if not exists repos (app text primary key references apps(id) on delete cascade, repo text not null, asset text not null default '', setup jsonb not null default '{}', tag text not null default '', note text not null default '', checked timestamptz not null default now());
create table if not exists limits (key text primary key, n int not null, until timestamptz not null);`

let db
export async function open(url = process.env.DATABASE_URL) {
  if (db) return db
  if (url) {
    const { neon } = await import('@neondatabase/serverless')
    const sql = neon(url)
    db = { q: (text, p = []) => sql.query(text, p), many: t => sql.transaction(t.map(([s, p = []]) => sql.query(s, p))) }
  } else {
    if (process.env.VERCEL) throw new Error('there is no database')
    const { PGlite } = await import('@electric-sql/' + 'pglite')
    const pg = new PGlite()
    db = { q: async (text, p = []) => (await pg.query(text, p)).rows, many: t => pg.transaction(async x => { for (const [s, p = []] of t) await x.query(s, p) }) }
    await pg.exec(SCHEMA)
  }
  return db
}
export async function migrate() { const d = await open(); for (const s of SCHEMA.split(';\n')) if (s.trim()) await d.q(s) }
// At most `most` times in `minutes`. False: too often.
export async function allow(key, most, minutes) {
  const d = await open()
  const [r] = await d.q(`insert into limits (key, n, until) values ($1, 1, now() + make_interval(mins => $2)) on conflict (key) do update set
    n = case when limits.until < now() then 1 else limits.n + 1 end, until = case when limits.until < now() then excluded.until else limits.until end returning n`, [key, minutes])
  if (r.n === 1 && Math.random() < 0.05) await d.many([['delete from limits where until < now()'], ['delete from sessions where expires < now()']])
  return r.n <= most
}
