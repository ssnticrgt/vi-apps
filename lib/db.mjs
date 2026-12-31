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
alter table users add column if not exists discord_id text;
alter table users add column if not exists discord_name text not null default '';
alter table users add column if not exists verified boolean not null default false;
alter table users add column if not exists discord_channel text not null default '';
alter table users add column if not exists discord_role text not null default '';
create unique index if not exists users_discord on users (discord_id) where discord_id is not null;
alter table apps add column if not exists restart boolean not null default false;
create table if not exists days (app text not null references apps(id) on delete cascade, day date not null, n int not null, primary key (app, day));
create table if not exists news (id serial primary key, title text not null, body text not null, app text references apps(id) on delete set null, until timestamptz not null, created timestamptz not null default now());
alter table news add column if not exists info text not null default '';
alter table news add column if not exists cover text not null default '';
alter table news add column if not exists shots jsonb not null default '[]';
alter table news add column if not exists links jsonb not null default '[]';
create table if not exists repos (app text primary key references apps(id) on delete cascade, repo text not null, asset text not null default '', setup jsonb not null default '{}', tag text not null default '', note text not null default '', checked timestamptz not null default now());
create table if not exists limits (key text primary key, n int not null, until timestamptz not null);
create table if not exists link_people (user_id int primary key references users(id) on delete cascade, bell text not null unique, rev int not null default 1, money int not null default 0,
  save_id text unique, save_name text not null default '', save_since timestamptz, seq int not null default 0, push boolean not null default false, created timestamptz not null default now());
create table if not exists link_friends (a int not null references users(id) on delete cascade, b int not null references users(id) on delete cascade, by_user int not null, status text not null,
  created timestamptz not null default now(), primary key (a, b), check (a < b));
create index if not exists link_friends_b on link_friends (b);
create table if not exists link_photos (id text primary key, user_id int not null references users(id) on delete cascade, car int, data bytea not null, created timestamptz not null default now());
create index if not exists link_photos_user on link_photos (user_id, created);
create table if not exists link_messages (id serial primary key, a int not null references users(id) on delete cascade, b int not null references users(id) on delete cascade, from_user int not null,
  kind text not null, body text not null default '', photo text, amount int, state text not null default '', created timestamptz not null default now());
create index if not exists link_messages_pair on link_messages (a, b, id);
create table if not exists link_reads (user_id int not null references users(id) on delete cascade, other int not null references users(id) on delete cascade, last int not null, primary key (user_id, other));
create table if not exists link_cars (id serial primary key, owner int not null references users(id) on delete cascade, model text not null, mods jsonb not null default '[]', engine real not null default 1,
  body real not null default 1, dirt real not null default 0, hands int not null default 1, created timestamptz not null default now());
create index if not exists link_cars_owner on link_cars (owner);
create table if not exists link_listings (id serial primary key, car int not null references link_cars(id) on delete cascade, seller int not null references users(id) on delete cascade, price int not null check (price > 0),
  note text not null default '', photos jsonb not null, status text not null default 'up', buyer int, created timestamptz not null default now(), ended timestamptz);
create unique index if not exists link_listings_car on link_listings (car) where status = 'up';
create index if not exists link_listings_up on link_listings (id) where status = 'up';
create table if not exists link_offers (id serial primary key, listing int not null references link_listings(id) on delete cascade, user_id int not null references users(id) on delete cascade, amount int not null check (amount >= 0),
  car int references link_cars(id) on delete cascade, status text not null default 'open', created timestamptz not null default now());
create unique index if not exists link_offers_one on link_offers (listing, user_id) where status = 'open';
create table if not exists link_ops (user_id int not null references users(id) on delete cascade, save_id text not null, seq int not null, kind text not null, amount int not null check (amount > 0),
  state text not null default 'new', created timestamptz not null default now(), primary key (user_id, save_id, seq));
create table if not exists link_money (id serial primary key, user_id int not null references users(id) on delete cascade, amount int not null, what text not null, note text not null default '', created timestamptz not null default now());
create index if not exists link_money_user on link_money (user_id, id);
create table if not exists link_reports (id serial primary key, by_user int not null references users(id) on delete cascade, about int not null references users(id) on delete cascade, what text not null, ref int not null, body text not null default '', photo text, created timestamptz not null default now(), unique (by_user, what, ref));`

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
