// Leonida Link VI: players of the game who are friends, their messages, their bank and the cars they sell each other. The
// phone in the game and the companion page (/leonida) ask for the same things here; only a game can bring money or cars in.
//
// Money lives here. A save only gives some of it (op "in") or gets some (op "out"). Every op has a number, and the save keeps
// the number of the last one it had, inside itself: when an older save is loaded, the game does again what that save has not had.
// Whatever changes more than one row is one statement, and it fails whole when a part of it does not hold (see `sure`).
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { open, allow } from './db.mjs'
import { face } from './faces.mjs'
import { counting, redis } from './active.mjs'
import * as push from './push.mjs'
import * as news from './news.mjs'
import { goesIn, MOTORCYCLES } from './kinds.mjs'
export const CARS = JSON.parse(readFileSync(new URL('./vehicles.json', import.meta.url), 'utf8'))
export const LIMITS = { in: 500000, out: 500000, send: 250000, price: 5000000, bank: 50000000, cars: 12, up: 6, newCars: 3, newMins: 30, photos: 60, friends: 200, saveDays: 30,
  // what the DMV charges: a portal, each way; and taking out a tracker (none, basic, advanced, military)
  fees: { car: 500, bike: 250, tracker: [0, 500, 2000, 5000] } }
export const PHOTO = [960, 540], PHOTO_MOST = 260 << 10
class No extends Error { constructor(text, code = 400) { super(text); this.code = code } }
const no = (text, code) => { throw new No(text, code) }
export const isNo = e => e instanceof No
const word = (v, n) => typeof v === 'string' ? v.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ').trim().slice(0, n) : ''
const whole = (v, most, least = 1) => Number.isSafeInteger(v) && v >= least && v <= most ? v : no(`Between $${least.toLocaleString('en-US')} and $${most.toLocaleString('en-US')}.`)
const id = v => Number.isSafeInteger(v) && v > 0 && v < 2 ** 31 ? v : no('That is not right.')
const slow = async (key, most, minutes, text = 'Slow down a little.') => await allow('ll ' + key, most, minutes) || no(text, 429)
const portal = model => MOTORCYCLES.has(model) ? LIMITS.fees.bike : LIMITS.fees.car
const TRACKERS = ['', 'Basic tracker', 'Advanced tracker', 'Military tracker']
const short = (n, p) => `That is ${usd(n)}, and your bank has ${usd(p.money)}. Top up first.`
const ONLY = 'Only cars and motorcycles can go in.'
const usd = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US')
const q = async (text, p) => (await open()).q(text, p)
// The last thing a statement says: 1 when `test` holds. Otherwise it divides by zero, and nothing of the statement happened.
const sure = test => `1 / (case when ${test} then 1 else 0 end) as ok`
const all = async (text, p, why) => { try { return await q(text, p) } catch (e) { if (/division by zero/i.test(e.message)) no(why); throw e } }

// ---- who
export async function person(u) {
  const [p] = await q('select * from link_people where user_id = $1', [u.id])
  return p ?? (await q('insert into link_people (user_id, bell) values ($1, $2) on conflict (user_id) do update set user_id = excluded.user_id returning *', [u.id, randomBytes(20).toString('hex')]))[0]
}
async function named(name, u) {
  const [x] = await q('select id, name, shown, avatar from users where name = $1 and not banned', [word(name, 20).toLowerCase()])
  if (!x) no('There is no player with that name.')
  if (x.id === u.id) no('That is you.')
  return x
}
const pair = (x, y) => x < y ? [x, y] : [y, x]
const between = async (x, y) => (await q('select * from link_friends where a = $1 and b = $2', pair(x, y)))[0]
async function friend(name, u) { const x = await named(name, u); if ((await between(u.id, x.id))?.status !== 'friends') no('You are not friends yet.'); return x }
const who = r => ({ name: r.name, shown: r.shown, face: face(r.avatar, r.name) })

// ---- the bell: a number that goes up when there is something new for somebody. Vercel keeps it, so asking often costs nothing
export async function bell(b) { const [r] = await q('select rev from link_people where bell = $1', [b]); return r?.rev ?? 0 }
async function ring(...ids) { return (await q('update link_people set rev = rev + 1 where user_id = any($1::int[]) returning bell', [ids])).map(r => 'bell-' + r.bell) }
async function tell(to, title, body, at = '') {
  const [p] = await q('select push from link_people where user_id = $1', [to])
  if (p?.push) await push.tell(to, { title, body: body.slice(0, 160), to: '/leonida' + at })
}
const here = new Map(), HERE = 600
export async function playing(b) { // no database: a game says so every few minutes
  if (counting()) await redis([['SET', 'll:' + b, 1, 'EX', HERE]]); else here.set(b, Date.now() + HERE * 1000)
}
async function on(bells) {
  if (!bells.length) return []
  try { return counting() ? (await redis([['MGET', ...bells.map(b => 'll:' + b)]]))[0].map(Boolean) : bells.map(b => (here.get(b) ?? 0) > Date.now()) } catch (e) { console.error('here', e.message); return bells.map(() => false) }
}

// ---- everything one player sees, but the market and a conversation
// The photos of a car: those it is for sale with, else the last ones its owner took of it, else those it was bought with.
const SHOTS = `coalesce((select jsonb_agg(z.id order by z.created) from (select id, created from link_photos where car = c.id and user_id = c.owner order by created desc limit 6) z), '[]') as shots,
  (select w.photos from link_listings w where w.car = c.id and (w.buyer = c.owner or w.seller = c.owner) and exists (select 1 from link_photos where id = w.photos ->> 0) order by w.id desc limit 1) as before`
// A car is at the DMV (Department of Multiversal Vehicles), where it can be sold and traded, or out in its owner's universe: then
// only its owner's game has it, and here it is a line in a list until it is put in again. `mods` is { items, out }.
const HELD = "(c.mods -> 'out') is null"
const CAR = `c.id, c.model, not ${HELD} as out, c.engine, c.body, c.dirt, c.hands`
const car = r => ({ id: r.id, model: r.model, name: CARS[r.model] ?? r.model, bike: MOTORCYCLES.has(r.model), out: !!r.out, engine: r.engine, body: r.body, dirt: r.dirt, hands: r.hands })
const full = async who => (await q(`select count(*)::int as n from link_cars c where owner = $1 and ${HELD}`, [who]))[0].n >= LIMITS.cars
const FULL = `Your place at the DMV is full: it holds ${LIMITS.cars} cars.`
// How many new cars can still go in, and in how many seconds it is all of them again. The time starts with the first one.
const rookies = async who => { const [r] = await q('select n, ceil(extract(epoch from until - now()))::int as wait from limits where key = $1 and until > now()', ['ll new ' + who]); return { left: Math.max(0, LIMITS.newCars - (r?.n ?? 0)), wait: r?.wait ?? 0 } }
export async function state(u, seq) {
  const p = await person(u)
  const [people, last, cars, offers, sent, money, ops, album, deals, days, fresh] = await Promise.all([
    q(`select f.status, f.by_user, x.id, x.name, x.shown, x.avatar, p.bell from link_friends f join users x on x.id = case when f.a = $1 then f.b else f.a end left join link_people p on p.user_id = x.id where (f.a = $1 or f.b = $1) and not x.banned order by x.name`, [u.id]),
    q(`select m.*, m.a + m.b - $1 as other, (select count(*)::int from link_messages n where n.a = m.a and n.b = m.b and n.from_user <> $1 and n.id > coalesce(r.last, 0)) as fresh
      from (select distinct on (a, b) * from link_messages where a = $1 or b = $1 order by a, b, id desc) m left join link_reads r on r.user_id = $1 and r.other = m.a + m.b - $1`, [u.id]),
    q(`select ${CAR}, ${SHOTS}, l.id as listing, l.price, l.note, l.photos from link_cars c left join link_listings l on l.car = c.id and l.status = 'up' where c.owner = $1 order by c.id desc`, [u.id]),
    q(`select o.id, o.listing, o.amount, o.car as swap, x.name, x.shown, x.avatar, sc.model as swap_model, lc.model from link_offers o join link_listings l on l.id = o.listing join link_cars lc on lc.id = l.car join users x on x.id = o.user_id left join link_cars sc on sc.id = o.car
      where l.seller = $1 and l.status = 'up' and o.status = 'open' and not x.banned order by o.id desc limit 50`, [u.id]),
    q(`select o.id, o.listing, o.amount, o.status, sc.model as swap_model, lc.model from link_offers o join link_listings l on l.id = o.listing join link_cars lc on lc.id = l.car left join link_cars sc on sc.id = o.car where o.user_id = $1 and o.created > now() - interval '14 days' order by o.id desc limit 20`, [u.id]),
    q('select amount, what, note, created from link_money where user_id = $1 order by id desc limit 60', [u.id]),
    Number.isSafeInteger(seq) ? q("select seq, kind, amount, state from link_ops where user_id = $1 and save_id = $2 and (seq > $3 or state = 'new') order by seq limit 200", [u.id, p.save_id, seq]) : null,
    q('select id, car, created as at from link_photos where user_id = $1 order by created desc limit 60', [u.id]),
    q(`select m.id, m.from_user, m.body, m.amount, m.state, x.name, x.shown, x.avatar from link_messages m join link_friends f on f.a = m.a and f.b = m.b and f.status = 'friends' join users x on x.id = m.a + m.b - $1
      where (m.a = $1 or m.b = $1) and m.kind = 'trade' and m.created > now() - interval '14 days' and (m.state = 'open' or m.from_user = $1) and not x.banned order by m.id desc limit 40`, [u.id]),
    q("select floor(extract(epoch from now() - created) / 86400)::int as d, coalesce(sum(amount) filter (where amount > 0), 0)::int as up, coalesce(-sum(amount) filter (where amount < 0), 0)::int as down from link_money where user_id = $1 and created > now() - interval '7 days' group by 1", [u.id]), rookies(u.id)])
  const friends = people.filter(x => x.status === 'friends'), live = await on(friends.map(x => x.bell ?? '-')), by = new Map(last.map(m => [m.other, m]))
  return {
    me: { ...who({ ...u, avatar: u.avatar ?? (await q('select avatar from users where id = $1', [u.id]))[0].avatar }), money: p.money, bell: p.bell, rev: p.rev, push: p.push,
      save: p.save_id && { id: p.save_id, name: p.save_name, since: p.save_since, next: new Date(new Date(p.save_since).getTime() + LIMITS.saveDays * 864e5) } },
    friends: friends.map((x, i) => { const m = by.get(x.id); return { ...who(x), on: live[i], fresh: m?.fresh ?? 0, last: m ? line(m, u.id) : '', at: m?.created ?? null } }).sort((x, y) => new Date(y.at ?? 0) - new Date(x.at ?? 0)),
    asks: people.filter(x => x.status === 'asked' && x.by_user !== u.id).map(who), asked: people.filter(x => x.status === 'asked' && x.by_user === u.id).map(who), blocked: people.filter(x => x.status === 'blocked' && x.by_user === u.id).map(who),
    cars: cars.map(r => ({ ...car(r), shots: r.shots, photos: r.listing ? r.photos : r.shots.length ? r.shots : r.before ?? [], listing: r.listing && { id: r.listing, price: r.price, note: r.note, photos: r.photos } })),
    offers: offers.map(o => ({ id: o.id, listing: o.listing, amount: o.amount, car: CARS[o.model], swap: o.swap_model && CARS[o.swap_model], ...who(o) })),
    sent: sent.map(o => ({ id: o.id, listing: o.listing, amount: o.amount, status: o.status, car: CARS[o.model], swap: o.swap_model && CARS[o.swap_model] })),
    trades: deals.map(m => ({ id: m.id, me: m.from_user === u.id, ...trade(m), ...who(m) })),
    money: money.map(m => ({ amount: m.amount, what: m.what, note: m.note, at: m.created })),
    // the last seven days, the last 24 hours first
    week: Array.from({ length: 7 }, (_, d) => { const x = days.find(x => x.d === d); return { up: x?.up ?? 0, down: x?.down ?? 0 } }), album, limits: LIMITS, fresh, ...(ops && { ops }),
  }
}
const line = (m, me) => (m.from_user === me ? 'You: ' : '') + (m.kind === 'photo' ? 'Photo' : m.kind === 'money' ? `Sent ${usd(m.amount)}` : m.kind === 'ask' ? `Asked for ${usd(m.amount)}` : m.kind === 'trade' ? 'Offered a trade' : m.body.slice(0, 80))

// A trade between friends is a message. Its body says which car each of them gives; above zero, whoever offers it also pays that
// much, and below zero the other one does.
const side = (c, pics) => c && { id: c.id, name: CARS[c.model] ?? c.model, photo: pics?.get(c.id) ?? null }
const trade = (m, pics) => { const t = JSON.parse(m.body); return { state: m.state, amount: m.amount, give: side(t.give, pics), want: side(t.want, pics) } }

// ---- pictures: JPEG, made by the game from its own screen
export function jpeg(b) {
  if (b.length < 200 || b.length > PHOTO_MOST || b[0] !== 0xff || b[1] !== 0xd8 || b.at(-2) !== 0xff || b.at(-1) !== 0xd9) return false
  let at = 2, size = null
  while (at + 4 < b.length) {
    if (b[at] !== 0xff) return false
    const k = b[at + 1], n = b[at + 2] * 256 + b[at + 3]
    if (k === 0xda) return !!size && size[0] === PHOTO[0] && size[1] === PHOTO[1]
    if (n < 2 || (k > 0xe0 && k <= 0xef) || k === 0xfe) return false // nothing but the picture: no place, no camera, no words
    if (k >= 0xc0 && k <= 0xc2) size = [b[at + 7] * 256 + b[at + 8], b[at + 5] * 256 + b[at + 6]]
    at += 2 + n
  }
  return false
}
export async function keep(u, b, of) {
  if (!jpeg(b)) no('That is not a photo from the game.')
  await slow(`photo ${u.id}`, 60, 1440, 'That is enough photos for today.')
  if (of && !(await q('select 1 from link_cars where id = $1 and owner = $2', [id(of), u.id])).length) no('That car is not yours.')
  const name = randomBytes(16).toString('hex')
  await q("insert into link_photos (id, user_id, car, data) values ($1, $2, $3, decode($4, 'hex'))", [name, u.id, of || null, Buffer.from(b).toString('hex')])
  return { photo: name, rings: await ring(u.id) }
}
export async function photo(u, name) {
  const [r] = await q(`select encode(data, 'base64') as b from link_photos p where id = $1 and ($3 or user_id = $2 or exists (select 1 from link_messages where photo = p.id and (a = $2 or b = $2))
    or p.car is not null and exists (select 1 from link_friends where a = least(p.user_id, $2) and b = greatest(p.user_id, $2) and status = 'friends')
    or exists (select 1 from link_listings l where l.photos ? p.id and (l.status = 'up' or l.buyer = $2)))`.replace('l.photos ? p.id', 'jsonb_exists(l.photos, p.id)'), [name, u.id, !!u.admin])
  return r ? Buffer.from(r.b, 'base64') : null
}
const own = async (u, l) => { const n = [...new Set(l)]; if (!n.every(x => typeof x === 'string' && /^[0-9a-f]{32}$/.test(x)) || (await q('select count(*)::int as n from link_photos where user_id = $1 and id = any($2::text[])', [u.id, n]))[0].n !== n.length) no('That photo is not yours.'); return n }

// ---- the market
const SHOW = `l.id, l.price, l.note, l.photos, l.created, c.model, c.engine, c.body, c.dirt, c.hands, x.name, x.shown, x.avatar, (l.seller = $1) as mine`
const listing = r => ({ id: r.id, price: r.price, note: r.note, photos: r.photos, at: r.created, car: { ...car(r), id: undefined }, by: who(r), mine: r.mine })
export async function market(u, f) {
  const words = word(f.find, 30).toLowerCase(), kind = { bikes: m => MOTORCYCLES.has(m), cars: m => !MOTORCYCLES.has(m) }[f.kind], models = words || kind ? Object.keys(CARS).filter(m => (!kind || kind(m)) && (CARS[m].toLowerCase().includes(words) || m.includes(words))) : null
  const l = await q(`select ${SHOW} from link_listings l join link_cars c on c.id = l.car join users x on x.id = l.seller where l.status = 'up' and not x.banned and ($2::int is null or l.id < $2) and ($3::text[] is null or c.model = any($3::text[]))
    and not exists (select 1 from link_friends f where f.status = 'blocked' and f.a = least($1, l.seller) and f.b = greatest($1, l.seller)) order by l.id desc limit 24`, [u.id, f.before ? id(f.before) : null, models])
  return { listings: l.map(listing), more: l.length === 24 }
}

// ---- what a player does. Each gives what to say back, and `rings`: whose bell went
export const acts = {
  async state(f, u) { return state(u, f.seq) },
  async market(f, u) { return market(u, f) },
  async one(f, u) {
    const [r] = await q(`select ${SHOW}, l.status from link_listings l join link_cars c on c.id = l.car join users x on x.id = l.seller where l.id = $2 and l.status = 'up' and not x.banned`, [u.id, id(f.id)])
    return r ? { listing: listing(r) } : no('That car is not for sale any more.', 404)
  },
  // ---- friends
  async add(f, u) {
    await slow(`add ${u.id}`, 30, 1440, 'That is enough requests for today.')
    const x = await named(f.name, u), was = await between(u.id, x.id), [a, b] = pair(u.id, x.id)
    if (was?.status === 'blocked') no(was.by_user === u.id ? 'You blocked that player. Unblock first.' : 'There is no player with that name.')
    if (was?.status === 'friends') no('You are friends already.')
    if (was && was.by_user !== u.id) return acts.yes(f, u)
    if (was) return { said: `${x.shown} has your request.` }
    if ((await q('select count(*)::int as n from link_friends where (a = $1 or b = $1)', [u.id]))[0].n >= LIMITS.friends) no('Your list is full.')
    await person(x); await q("insert into link_friends (a, b, by_user, status) values ($1, $2, $3, 'asked') on conflict do nothing", [a, b, u.id])
    await tell(x.id, 'Friend request', `${u.shown} wants to be your friend.`)
    return { said: `Request sent to ${x.shown}.`, rings: await ring(u.id, x.id) }
  },
  async yes(f, u) {
    const x = await named(f.name, u)
    if (!(await q("update link_friends set status = 'friends', created = now() where a = $1 and b = $2 and status = 'asked' and by_user = $3 returning a", [...pair(u.id, x.id), x.id])).length) no('That request is gone.')
    await tell(x.id, 'New friend', `${u.shown} accepted your request.`)
    return { said: `You and ${x.shown} are friends.`, rings: await ring(u.id, x.id) }
  },
  async remove(f, u) { // a friend, a request either way, or a block of one's own
    const x = await named(f.name, u); await q("delete from link_friends where a = $1 and b = $2 and (status <> 'blocked' or by_user = $3)", [...pair(u.id, x.id), u.id])
    return { rings: await ring(u.id, x.id) }
  },
  async block(f, u) {
    const x = await named(f.name, u); await q("insert into link_friends (a, b, by_user, status) values ($1, $2, $3, 'blocked') on conflict (a, b) do update set status = 'blocked', by_user = case when link_friends.status = 'blocked' then link_friends.by_user else excluded.by_user end", [...pair(u.id, x.id), u.id])
    return { said: `${x.shown} is blocked.`, rings: await ring(u.id, x.id) }
  },
  // ---- messages
  async thread(f, u) {
    const x = await friend(f.name, u), [a, b] = pair(u.id, x.id)
    const l = (await q('select id, from_user, kind, body, photo, amount, state, created from link_messages where a = $1 and b = $2 and ($3::int is null or id < $3) order by id desc limit 40', [a, b, f.before ? id(f.before) : null])).reverse()
    if (l.length && !f.before) await q('insert into link_reads (user_id, other, last) values ($1, $2, $3) on conflict (user_id, other) do update set last = greatest(link_reads.last, excluded.last)', [u.id, x.id, l.at(-1).id])
    const ids = l.filter(m => m.kind === 'trade').flatMap(m => { const t = JSON.parse(m.body); return [t.give?.id, t.want?.id] }).filter(Boolean)
    const pics = new Map(ids.length ? (await q('select distinct on (p.car) p.car, p.id from link_photos p where p.user_id in ($1, $2) and p.car = any($3::int[]) order by p.car, p.created desc', [u.id, x.id, ids])).map(r => [r.car, r.id]) : [])
    return { with: who(x), messages: l.map(m => ({ id: m.id, me: m.from_user === u.id, kind: m.kind, body: m.kind === 'trade' ? '' : m.body, photo: m.photo, amount: m.amount, state: m.state, at: m.created, ...(m.kind === 'trade' && trade(m, pics)) })) }
  },
  async say(f, u) {
    const x = await friend(f.name, u), text = word(f.body, 500), pic = f.photo ? (await own(u, [f.photo]))[0] : null
    if (!text && !pic) no('Write something first.')
    await slow(`say ${u.id}`, 40, 1); await slow(`say day ${u.id}`, 2000, 1440)
    await q('insert into link_messages (a, b, from_user, kind, body, photo) values ($1, $2, $3, $4, $5, $6)', [...pair(u.id, x.id), u.id, pic ? 'photo' : 'text', text, pic])
    await tell(x.id, u.shown, pic ? 'Sent you a photo.' : text, '#chat-' + u.name)
    return { rings: await ring(u.id, x.id) }
  },
  // ---- money between friends
  async send(f, u) {
    const x = await friend(f.name, u); await pay(u, x, whole(f.amount, LIMITS.send), word(f.note, 60))
    return { said: `${usd(f.amount)} sent to ${x.shown}.`, rings: await ring(u.id, x.id) }
  },
  async ask(f, u) {
    const x = await friend(f.name, u), n = whole(f.amount, LIMITS.send)
    await slow(`ask ${u.id}`, 20, 60)
    await q("insert into link_messages (a, b, from_user, kind, body, amount, state) values ($1, $2, $3, 'ask', $4, $5, 'open')", [...pair(u.id, x.id), u.id, word(f.note, 60), n])
    await tell(x.id, u.shown, `Asks you for ${usd(n)}.`, '#chat-' + u.name)
    return { said: `You asked ${x.shown} for ${usd(n)}.`, rings: await ring(u.id, x.id) }
  },
  async answer(f, u) { // to somebody who asked
    const [m] = await q("select m.*, x.name from link_messages m join users x on x.id = m.from_user where m.id = $1 and m.kind = 'ask' and m.state = 'open' and m.from_user <> $2 and (m.a = $2 or m.b = $2)", [id(f.id), u.id])
    if (!m) no('That was answered already.')
    const x = await friend(m.name, u)
    if (f.yes === true) await pay(u, x, m.amount, m.body, m.id)
    else await q("update link_messages set state = 'no' where id = $1 and state = 'open'", [m.id])
    return { said: f.yes === true ? `${usd(m.amount)} sent to ${x.shown}.` : 'You said no.', rings: await ring(u.id, x.id) }
  },
  // ---- a trade with a friend, without the market
  async cars(f, u) { // what a friend has that could be traded
    const x = await friend(f.name, u), l = await q(`select ${CAR}, ${SHOTS} from link_cars c where c.owner = $1 and ${HELD} and not exists (select 1 from link_listings where car = c.id and status = 'up') order by c.id desc`, [x.id])
    const sale = await q(`select ${SHOW} from link_listings l join link_cars c on c.id = l.car join users x on x.id = l.seller where l.seller = $2 and l.status = 'up' order by l.id desc`, [u.id, x.id])
    return { cars: l.map(r => ({ ...car(r), photos: r.shots.length ? r.shots : r.before ?? [] })), sale: sale.map(listing) }
  },
  async trade(f, u) {
    const x = await friend(f.name, u), n = f.amount === undefined ? 0 : whole(f.amount, LIMITS.price, -LIMITS.price), give = f.give ? id(f.give) : null, want = f.want ? id(f.want) : null
    if (!give && !want) no('A trade needs a car.')
    await slow(`trade ${u.id}`, 40, 60)
    const l = await q(`select c.id, c.model, c.owner from link_cars c where (c.id = $1 and c.owner = $2 or c.id = $3 and c.owner = $4) and ${HELD} and not exists (select 1 from link_listings where car = c.id and status = 'up')`, [give, u.id, want, x.id]), of = i => { const c = l.find(c => c.id === i); return c ? { id: c.id, model: c.model } : null }
    if (give && !of(give)) no('That car is not at the DMV, or it is for sale.')
    if (want && !of(want)) no(`${x.shown} does not have that car at the DMV any more, or it is for sale.`)
    if (n > 0 && (await person(u)).money < n) no('You do not have that much in your bank.')
    await q("insert into link_messages (a, b, from_user, kind, body, amount, state) values ($1, $2, $3, 'trade', $4, $5, 'open')", [...pair(u.id, x.id), u.id, JSON.stringify({ give: of(give), want: of(want) }), n])
    await tell(x.id, u.shown, want ? `Offers you a trade for your ${CARS[of(want).model]}.` : `Offers you their ${CARS[of(give).model]}.`, '#chat-' + u.name)
    return { said: `Offered to ${x.shown}.`, rings: await ring(u.id, x.id) }
  },
  async deal(f, u) { // the answer to a trade, or one's own taken back
    const [m] = await q("select m.*, x.name from link_messages m join users x on x.id = m.a + m.b - $2 where m.id = $1 and m.kind = 'trade' and m.state = 'open' and (m.a = $2 or m.b = $2)", [id(f.id), u.id])
    if (!m) no('That trade is over.')
    const x = await named(m.name, u), mine = m.from_user === u.id
    if (f.yes !== true || mine) { await q("update link_messages set state = $2 where id = $1 and state = 'open'", [m.id, mine ? 'off' : 'no']); return { said: mine ? 'You took it back.' : 'You said no.', rings: await ring(u.id, x.id) } }
    await friend(m.name, u); await swap(m, x, u)
    await tell(x.id, u.shown, 'Accepted your trade.', '#chat-' + u.name)
    return { said: 'Done. The cars and the money are where they belong.', rings: await ring(u.id, x.id) }
  },
  // ---- selling and buying
  async price(f, u) { const n = whole(f.price, LIMITS.price); if (!(await q("update link_listings set price = $3 where id = $1 and seller = $2 and status = 'up' returning id", [id(f.id), u.id, n])).length) no('It is not for sale any more.'); return { said: 'New price saved.', rings: await ring(u.id) } },
  async sell(f, u) {
    const c = id(f.car), n = whole(f.price, LIMITS.price)
    if (!Array.isArray(f.photos) || f.photos.length < 1 || f.photos.length > 6) no('A car needs 1 to 6 photos.')
    const pics = await own(u, f.photos), [is] = await q('select model from link_cars where id = $1 and owner = $2', [c, u.id])
    if (is && !goesIn(is.model)) no('Only cars and motorcycles can be sold.')
    if ((await q('select count(*)::int as n from link_photos where id = any($1::text[]) and car = $2', [pics, c]))[0].n !== pics.length) no('Those photos are of another car.')
    if ((await q("select count(*)::int as n from link_listings where seller = $1 and status = 'up'", [u.id]))[0].n >= LIMITS.up) no(`You can sell ${LIMITS.up} cars at a time.`)
    const r = await q(`insert into link_listings (car, seller, price, note, photos) select id, owner, $3, $4, $5::jsonb from link_cars c where id = $1 and owner = $2 and ${HELD} on conflict (car) where status = 'up' do nothing returning id`, [c, u.id, n, word(f.note, 140), JSON.stringify(pics)])
    if (!r.length) no('That car is not at the DMV, or it is for sale already.')
    return { said: 'Your car is up for sale.', listing: r[0].id, rings: await ring(u.id) }
  },
  async unsell(f, u) {
    const r = await q("with l as (update link_listings set status = 'off', ended = now() where id = $1 and seller = $2 and status = 'up' returning id), o as (update link_offers set status = 'no' where listing in (select id from l) and status = 'open' returning user_id) select (select count(*)::int from l) as n, coalesce((select array_agg(user_id) from o), '{}') as who", [id(f.id), u.id])
    if (!r[0].n) no('It is not for sale any more.')
    return { said: 'It is not for sale any more.', rings: await ring(u.id, ...r[0].who) }
  },
  async buy(f, u) {
    await person(u); const [l] = await q("select * from link_listings where id = $1 and status = 'up'", [id(f.id)])
    if (!l) no('Somebody was faster: it is sold.')
    if ((await between(u.id, l.seller))?.status === 'blocked') no('It is not for sale any more.')
    if (l.price !== f.price) no('The price changed. Look again.')
    return deal(u.id, l, l.price, null)
  },
  async offer(f, u) {
    const n = whole(f.amount, LIMITS.price, 0), swap = f.car ? id(f.car) : null
    if (!n && !swap) no('Offer money, a car or both.')
    await slow(`offer ${u.id}`, 40, 60)
    const [l] = await q("select l.*, c.model from link_listings l join link_cars c on c.id = l.car where l.id = $1 and l.status = 'up'", [id(f.id)])
    if (!l) no('It is not for sale any more.')
    if (l.seller === u.id) no('That is your own car.')
    if ((await between(u.id, l.seller))?.status === 'blocked') no('It is not for sale any more.')
    if (swap && !(await q(`select 1 from link_cars c where id = $1 and owner = $2 and ${HELD}`, [swap, u.id])).length) no('That car is not yours, or it is not at the DMV.')
    if ((await person(u)).money < n) no('You do not have that much in your bank.')
    await q("insert into link_offers (listing, user_id, amount, car) values ($1, $2, $3, $4) on conflict (listing, user_id) where status = 'open' do update set amount = excluded.amount, car = excluded.car, created = now()", [l.id, u.id, n, swap])
    await tell(l.seller, 'New offer', `${u.shown} offers ${[n && usd(n), swap && 'a car'].filter(Boolean).join(' and ')} for your ${CARS[l.model]}.`, '#garage')
    return { said: 'Offer sent.', rings: await ring(u.id, l.seller) }
  },
  async take(f, u) {
    const [o] = await q("select o.* from link_offers o join link_listings l on l.id = o.listing where o.id = $1 and l.seller = $2 and o.status = 'open' and l.status = 'up'", [id(f.id), u.id])
    if (!o) no('That offer is gone.')
    const [l] = await q('select * from link_listings where id = $1', [o.listing]); return deal(o.user_id, l, o.amount, o)
  },
  async refuse(f, u) { // an offer one got, or one's own
    const [o] = await q("update link_offers o set status = case when o.user_id = $2 then 'off' else 'no' end from link_listings l where o.id = $1 and l.id = o.listing and (l.seller = $2 or o.user_id = $2) and o.status = 'open' returning o.user_id, l.seller", [id(f.id), u.id])
    if (!o) no('That offer is gone.')
    return { rings: await ring(o.user_id, o.seller) }
  },
  async scrap(f, u) { if (!(await q("delete from link_cars c where id = $1 and owner = $2 and not exists (select 1 from link_listings where car = c.id and status = 'up') returning id", [id(f.car), u.id])).length) no('It is for sale, or it is not yours.'); return { said: 'It is not in Leonida Link any more.', rings: await ring(u.id) } },
  async unphoto(f, u) {
    if (!(await q("delete from link_photos p where id = $1 and user_id = $2 and not exists (select 1 from link_messages where photo = p.id) and not exists (select 1 from link_listings l where l.status = 'up' and jsonb_exists(l.photos, p.id)) returning id", [word(f.photo, 32), u.id])).length) no('That photo is in a chat or on the market.')
    return { said: 'Deleted.', rings: await ring(u.id) }
  },
  // ---- keeping order
  async report(f, u) {
    await slow(`report ${u.id}`, 20, 1440)
    const r = f.message ? await q("insert into link_reports (by_user, about, what, ref, body, photo) select $2, from_user, 'message', id, body, photo from link_messages where id = $1 and (a = $2 or b = $2) and from_user <> $2 on conflict do nothing returning id", [id(f.message), u.id])
      : await q("insert into link_reports (by_user, about, what, ref, body, photo) select $2, seller, 'listing', id, note, photos ->> 0 from link_listings where id = $1 and seller <> $2 on conflict do nothing returning id", [id(f.listing), u.id])
    if (r.length) await push.tellBosses({ title: 'Leonida Link: a report', body: `${u.shown} reported a ${f.message ? 'message' : 'car for sale'}.`, to: '/dashboard/leonida' }, 0)
    return { said: 'Thank you. Someone will look at it.' }
  },
}
// Only in the browser.
export const web = {
  async state(f, u) { return { ...await state(u), news: (await news.forGame()).slice(0, 3) } },
  async push(f, u) {
    if (!push.good(f)) no('This browser’s notifications are not known here.')
    if (!await push.add(u.id, f)) no('They are on in ten browsers already.')
    await person(u); await q('update link_people set push = true where user_id = $1', [u.id]); return { said: 'Notifications are on.' }
  },
  async unpush(f, u) { await q('update link_people set push = false where user_id = $1', [u.id]); if (!u.admin) await push.forget(u.id, f.endpoint); return { said: 'Notifications are off.' } },
}
// Only from the game: what goes in and out of a save. The kind of an operation is the way it goes, and "_buckme" after it
// when the game's own bank has the money; without it, it is cash.
const kindOf = (way, f) => way + (f.where === 'buckme' ? '_buckme' : '')
const linked = async (f, u) => { const p = await person(u); if (!p.save_id || p.save_id !== f.save) no('This is not the save you linked.', 409); return p }
const today = async (u, what) => (await q("select coalesce(sum(amount), 0)::int as n from link_ops where user_id = $1 and kind like $2 || '%' and state <> 'void' and created > now() - interval '1 day'", [u.id, what]))[0].n
export const play = {
  // The save this account plays with. It can be another one after 30 days.
  async save(f, u) {
    const name = word(f.name, 40), p = await person(u)
    if (!/^[0-9a-f]{32}$/.test(f.save ?? '')) no('That is not right.')
    if (p.save_id === f.save) return { said: 'It is linked already.' }
    if (p.save_since && Date.now() - new Date(p.save_since) < LIMITS.saveDays * 864e5) no(`You can change your save on ${new Date(new Date(p.save_since).getTime() + LIMITS.saveDays * 864e5).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}.`)
    if ((await q('select 1 from link_people where save_id = $1', [f.save])).length) no('Another account plays with that save.')
    // what was on its way to the old save comes back
    const r = await q(`with v as (update link_ops set state = 'void' where user_id = $1 and state = 'new' returning kind, amount), back as (select coalesce(sum(amount), 0)::int as n from v where kind like 'out%'),
      l as (insert into link_money (user_id, amount, what) select $1, n, 'Back from your old save' from back where n > 0)
      update link_people set money = money + (select n from back), save_id = $2, save_name = $3, save_since = now(), seq = coalesce((select max(seq) from link_ops where user_id = $1 and save_id = $2), 0)
      where user_id = $1 and save_id is not distinct from $4 returning seq`, [u.id, f.save, name || 'Story', p.save_id])
    if (!r.length) no('Try again.')
    return { said: 'Your save is linked.', rings: await ring(u.id) }
  },
  async topup(f, u) {
    await linked(f, u); const n = whole(f.amount, LIMITS.in)
    if (await today(u, 'in') + n > LIMITS.in) no(`You can put in ${usd(LIMITS.in)} a day.`)
    await q("with s as (update link_people set seq = seq + 1 where user_id = $1 and save_id = $2 returning seq) insert into link_ops (user_id, save_id, seq, kind, amount) select $1, $2, seq, $4, $3 from s", [u.id, f.save, n, kindOf('in', f)])
    return { rings: await ring(u.id) }
  },
  async withdraw(f, u) {
    await linked(f, u); const n = whole(f.amount, LIMITS.out)
    if (await today(u, 'out') + n > LIMITS.out) no(`You can take out ${usd(LIMITS.out)} a day.`)
    const r = await q(`with s as (update link_people set seq = seq + 1, money = money - $3 where user_id = $1 and save_id = $2 and money >= $3 returning seq), l as (insert into link_money (user_id, amount, what) select $1, -$3, $5 from s)
      insert into link_ops (user_id, save_id, seq, kind, amount) select $1, $2, seq, $4, $3 from s returning seq`, [u.id, f.save, n, kindOf('out', f), f.where === 'buckme' ? 'To your BuckMe' : 'To your cash'])
    if (!r.length) no('You do not have that much in your bank.')
    return { rings: await ring(u.id) }
  },
  // The save has had op `seq` (ok), or could not: there was not enough, or no room for it.
  async done(f, u) {
    await linked(f, u); const seq = id(f.seq), key = [u.id, f.save, seq]
    if (f.ok === true) await q(`with o as (update link_ops set state = 'done' where user_id = $1 and save_id = $2 and seq = $3 and state = 'new' returning kind, amount), l as (insert into link_money (user_id, amount, what) select $1, amount, case when kind = 'in' then 'From your cash' else 'From your BuckMe' end from o where kind like 'in%')
      update link_people set money = money + (select amount from o) where user_id = $1 and exists (select 1 from o where kind like 'in%')`, key)
    // money that came in before, out of a newer save than this one: it is owed, even below zero
    else await q(`with was as (select kind, amount, state from link_ops where user_id = $1 and save_id = $2 and seq = $3), o as (update link_ops p set state = 'void' from was where p.user_id = $1 and p.save_id = $2 and p.seq = $3 and p.state = was.state and (was.state = 'new' or was.state = 'done' and was.kind like 'in%') returning p.amount),
      d as (select case when was.kind like 'in%' and was.state = 'done' then -was.amount when was.kind like 'out%' and was.state = 'new' then was.amount else 0 end as n from was where exists (select 1 from o)),
      l as (insert into link_money (user_id, amount, what) select $1, n, case when n < 0 then 'An older save was loaded' else 'Back in your bank' end from d where n <> 0)
      update link_people set money = money + (select n from d) where user_id = $1 and exists (select 1 from d where n <> 0)`, key)
    return { rings: await ring(u.id) }
  },
  // The car they stand at goes to the DMV, with its photos. It is one that is in the list as out in their universe (id), or a new one.
  // They pay the portal, and more when somebody has to take a tracker out. One that was sold in the game (sold) is off the game's
  // list already, so it is never refused for money or for its number: the bank can go below zero for it.
  async car(f, u) {
    const me = await linked(f, u), c = f.car ?? {}, back = f.id ? id(f.id) : null, sold = f.sold === true, pics = f.photos === undefined ? [] : Array.isArray(f.photos) && f.photos.length <= 6 ? await own(u, f.photos) : no('Up to 6 photos.')
    if (typeof c.model !== 'string' || !Object.hasOwn(CARS, c.model) ) no('That one cannot be kept.')
    if (!goesIn(c.model)) no(ONLY)
    const mods = parts(c), level = [1, 2, 3].includes(c.tracker) ? c.tracker : 0, fee = portal(c.model), more = LIMITS.fees.tracker[level], name = CARS[c.model], NOT = 'That is not the car that is out in your universe.'
    if (back && !(await q(`select 1 from link_cars c where owner = $1 and model = $2 and id = $3 and not ${HELD}`, [u.id, c.model, back])).length) no(NOT)
    if (await full(u.id)) no(FULL)
    if (!sold) {
      const { left, wait } = back ? { left: 1 } : await rookies(u.id)
      if (!left) no(`${LIMITS.newCars} new ones every ${LIMITS.newMins} minutes. Next one in ${Math.ceil(wait / 60)} min.`, 429)
      if (me.money < fee + more) no(short(fee + more, me))
    }
    const given = [u.id, c.model, JSON.stringify({ items: mods }), part(c.engine), part(c.body), part(c.dirt), fee, more, sold, name, TRACKERS[level]]
    const [r] = await all(`with p as (update link_people set money = money - $7::int - $8::int where user_id = $1 and ($9::boolean or money >= $7::int + $8::int) returning 1),
      ${back ? `t as (select 1), c as (update link_cars c set mods = $3::jsonb, engine = $4, body = $5, dirt = $6 where owner = $1 and model = $2 and id = $12 and not ${HELD} returning id)`
        : `t as (insert into limits (key, n, until) values ($12, 1, now() + make_interval(mins => ${LIMITS.newMins})) on conflict (key) do update set n = case when limits.until < now() then 1 else limits.n + 1 end, until = case when limits.until < now() then excluded.until else limits.until end where $9::boolean or limits.until < now() or limits.n < ${LIMITS.newCars} returning 1),
      c as (insert into link_cars (owner, model, mods, engine, body, dirt) values ($1, $2, $3::jsonb, $4, $5, $6) returning id)`},
      l as (insert into link_money (user_id, amount, what, note) select $1, -n, what, $10::text from (values ($7::int, 'Portal to the DMV'), ($8::int, $11::text)) v (n, what) where n > 0)
      select (select id from c) as id, ${sure('(select count(*) from p) = 1 and (select count(*) from t) = 1 and (select count(*) from c) = 1')}`, [...given, back ?? 'll new ' + u.id], 'It did not go through. Try again.')
    if (pics.length) await q('update link_photos set car = $2 where user_id = $1 and id = any($3::text[])', [u.id, r.id, pics])
    return { said: `The ${name} goes to the DMV.`, car: r.id, rings: await ring(u.id) }
  },
  // Out of the DMV: from here on their game has it. A game that lost it says `stay` and asks again. What it looks like goes with it.
  // itself: their game has it already, without a portal. What was paid is kept with it, for when it never gets there.
  async bring(f, u) {
    const me = await linked(f, u), n = id(f.id), [is] = await q(`select model from link_cars c where id = $1 and owner = $2 and ${HELD} and not exists (select 1 from link_listings where car = c.id and status = 'up')`, [n, u.id]), GONE = 'It is for sale, or it is in your universe already.'
    if (!is) no(GONE)
    const fee = f.itself === true ? 0 : portal(is.model); if (fee && me.money < fee) no(short(fee, me))
    const [r] = await all(`with c as (update link_cars c set mods = jsonb_build_object('items', case when jsonb_typeof(mods) = 'object' then mods -> 'items' else mods end, 'out', true, 'paid', $3::int) where id = $1 and owner = $2 and ${HELD} and not exists (select 1 from link_listings where car = c.id and status = 'up') returning id, model, mods, engine, body, dirt),
      o as (update link_offers set status = 'off' where car in (select id from c) and status = 'open'),
      p as (update link_people set money = money - $3::int where user_id = $2 and ($3::int = 0 or money >= $3::int) and exists (select 1 from c) returning 1),
      l as (insert into link_money (user_id, amount, what, note) select $2, -$3::int, 'Portal to your universe', $4::text from c where $3::int > 0)
      select c.*, ${sure('(select count(*) from p) = 1')} from c`, [n, u.id, fee, CARS[is.model]], 'It did not go through. Try again.')
    if (!r) no(GONE)
    return { car: { id: r.id, model: r.model, engine: r.engine, body: r.body, dirt: r.dirt, mods: r.mods.items }, rings: await ring(u.id) }
  },
  // Back at the DMV without the game sending it. never: it did not get there, and the portal is paid back. sold: they sold it in the
  // game, and somebody fetched it from the buyer, through a portal.
  async stay(f, u) {
    await linked(f, u); const n = id(f.id), [is] = await q('select model from link_cars where id = $1 and owner = $2', [n, u.id])
    if (is) await q(`with o as (select id, case when $3::boolean then coalesce((mods ->> 'paid')::int, 0) when $4::boolean then -$5::int else 0 end as n from link_cars c where id = $1 and owner = $2 and not ${HELD} for update),
      c as (update link_cars c set mods = mods - 'out' - 'paid' where id in (select id from o)),
      l as (insert into link_money (user_id, amount, what, note) select $2, n, case when n > 0 then 'Portal, paid back' else 'Portal to the DMV' end, $6::text from o where n <> 0)
      update link_people set money = money + (select n from o) where user_id = $2 and exists (select 1 from o where n <> 0)`, [n, u.id, f.never === true, f.sold === true, portal(is.model), CARS[is.model]])
    return { rings: await ring(u.id) }
  },
}
const part = v => typeof v === 'number' && v >= 0 && v <= 1 ? v : 1
// Everything that is fitted to it, paints too: about 140 numbers.
const parts = c => c.mods && typeof c.mods === 'object' && !Object.keys(c.mods).length ? [] : Array.isArray(c.mods) && c.mods.length <= 400 && c.mods.every(x => Number.isSafeInteger(x) && x > 0 && x <= 0xffffffff) ? c.mods : no('That is not right.')
async function pay(u, x, n, note, ask = null) {
  await person(u); await person(x)
  const sent = -(await q("select coalesce(sum(amount), 0)::int as n from link_money where user_id = $1 and what like 'To %' and what not in ('To your wallet', 'To your cash', 'To your BuckMe') and created > now() - interval '1 day'", [u.id]))[0].n
  if (sent + n > LIMITS.send) no(`You can send ${usd(LIMITS.send)} a day.`)
  const [a, b] = pair(u.id, x.id)
  await all(`with p as (update link_people set money = money - $3 where user_id = $1 and money >= $3 returning 1), g as (update link_people set money = money + $3 where user_id = $2 and money + $3 <= ${LIMITS.bank} returning 1),
    k as (update link_messages set state = 'paid' where id = $4 and state = 'open' returning 1), m as (insert into link_messages (a, b, from_user, kind, body, amount) values ($5, $6, $1, 'money', $7, $3)),
    l as (insert into link_money (user_id, amount, what, note) values ($1, -$3, $8, $7), ($2, $3, $9, $7))
    select ${sure('(select count(*) from p) = 1 and (select count(*) from g) = 1 and ($4::int is null or (select count(*) from k) = 1)')}`, [u.id, x.id, n, ask, a, b, note, 'To ' + x.shown, 'From ' + u.shown], 'You do not have that much in your bank.')
  await tell(x.id, u.shown, `Sent you ${usd(n)}.`, '#chat-' + u.name)
}
// A car goes to `buyer` for money, and maybe a car of theirs the other way. All of it or nothing.
async function deal(buyer, l, n, offer) {
  if (buyer === l.seller) no('That is your own car.')
  const [[c], [x], [y]] = await Promise.all([q('select model from link_cars where id = $1', [l.car]), q('select id, shown, banned from users where id = $1', [buyer]), q('select id, shown, banned from users where id = $1', [l.seller])])
  if (!c || !x || !y || x.banned || y.banned) no('It is not for sale any more.')
  if (!offer?.car && await full(buyer)) no(offer ? `${x.shown} has no room left at the DMV.` : FULL)
  const swap = offer?.car ?? null, name = CARS[c.model]
  await all(`with s as (update link_listings set status = 'sold', buyer = $2, ended = now() where id = $1 and status = 'up' and price = $7 returning 1),
    p as (update link_people set money = money - $4 where user_id = $2 and money >= $4 returning 1), g as (update link_people set money = money + $4 where user_id = $3 and money + $4 <= ${LIMITS.bank} returning 1),
    c as (update link_cars c set owner = case when id = $5 then $2 else $3 end, hands = hands + 1 where ${HELD} and ((id = $5 and owner = $3) or (id = $6 and owner = $2 and not exists (select 1 from link_listings where car = $6 and status = 'up'))) returning 1),
    o as (update link_offers set status = 'yes' where id = $8 and status = 'open' and amount = $4 and car is not distinct from $6 returning 1),
    m as (insert into link_money (user_id, amount, what, note) select * from (values ($2::int, -$4::int, 'Bought a car', $9), ($3::int, $4::int, 'Sold a car', $9)) v where $4 > 0)
    select ${sure('(select count(*) from s) = 1 and (select count(*) from p) = 1 and (select count(*) from g) = 1 and (select count(*) from c) = (case when $6::int is null then 1 else 2 end) and ($8::int is null or (select count(*) from o) = 1)')}`,
  [l.id, buyer, l.seller, n, l.car, swap, l.price, offer?.id ?? null, name], offer ? 'It did not go through: the money or the car they offered is not there any more.' : 'It did not go through. Is there enough money in your bank?')
  const left = await q("update link_offers set status = 'no' where status = 'open' and (listing = $1 or car = $2 or car = $3) returning user_id", [l.id, l.car, swap])
  await tell(offer ? buyer : l.seller, offer ? 'Offer accepted' : 'Sold', offer ? `The ${name} waits for you at the DMV.` : `${x.shown} bought your ${name} for ${usd(n)}.`, '#garage')
  return { said: offer ? `${x.shown} has your ${name} now.` : `The ${name} waits for you at the DMV.`, rings: await ring(buyer, l.seller, ...left.map(r => r.user_id)) }
}

// What `from` offered in message m, and `to` accepts. All of it or nothing.
async function swap(m, from, to) {
  const { give, want } = JSON.parse(m.body), name = [give, want].filter(Boolean).map(c => CARS[c.model]).join(' and ')
  await person(from); await person(to)
  for (const [x, gets, gives] of [[from, want, give], [to, give, want]]) if (gets && !gives && await full(x.id)) no(x === to ? FULL : `${x.shown} has no room left at the DMV.`)
  await all(`with k as (update link_messages set state = 'yes' where id = $1 and kind = 'trade' and state = 'open' returning 1),
    p as (update link_people set money = money + (case when user_id = $2 then -$4::int else $4::int end) where user_id in ($2, $3) and (case when user_id = $2 then $4::int else -$4::int end <= 0 or money >= abs($4::int)) and (case when user_id = $2 then $4::int else -$4::int end >= 0 or money + abs($4::int) <= ${LIMITS.bank}) returning 1),
    c as (update link_cars c set owner = case when id = $5 then $3 else $2 end, hands = hands + 1 where (id = $5 and owner = $2 or id = $6 and owner = $3) and ${HELD} and not exists (select 1 from link_listings where car = c.id and status = 'up') returning 1),
    l as (insert into link_money (user_id, amount, what, note) select * from (values ($2::int, -$4::int, $7, $9), ($3::int, $4::int, $8, $9)) v where $4::int <> 0)
    select ${sure('(select count(*) from k) = 1 and (select count(*) from p) = 2 and (select count(*) from c) = (case when $5::int is null or $6::int is null then 1 else 2 end)')}`,
  [m.id, from.id, to.id, m.amount, give?.id ?? null, want?.id ?? null, 'Trade with ' + to.shown, 'Trade with ' + from.shown, name], 'It did not go through: the money or a car is not there any more.')
  const left = await q("update link_offers set status = 'no' where status = 'open' and car = any($1::int[]) returning user_id", [[give?.id, want?.id].filter(Boolean)])
  if (left.length) await ring(...left.map(r => r.user_id))
}

// ---- for who runs the site
export const reports = () => q('select r.*, x.shown as by_shown, y.name as about_name, y.shown as about_shown from link_reports r join users x on x.id = r.by_user join users y on y.id = r.about order by r.id desc limit 100')
export async function settle(f) {
  const [r] = await q('delete from link_reports where id = $1 returning *', [id(Number(f.id))]); if (!r) no('That report is gone.')
  if (f.what !== 'remove') return []
  if (r.what === 'message') { await q('delete from link_messages where id = $1', [r.ref]); if (r.photo) await q('delete from link_photos where id = $1', [r.photo]) }
  else { const [l] = await q("update link_listings set status = 'off', ended = now() where id = $1 and status = 'up' returning photos", [r.ref]); if (l) await q('delete from link_photos where id = any($1::text[])', [l.photos]) }
  return ring(r.about, r.by_user)
}
// Old messages go after 90 days, and photos nobody shows after 30. The last ones of a car stay as long as it has an owner.
export async function sweep() {
  await (await open()).many([["delete from link_messages where created < now() - interval '90 days'"],
    [`delete from link_photos p where created < now() - interval '30 days' and not exists (select 1 from link_messages where photo = p.id) and not exists (select 1 from link_listings l where l.status = 'up' and jsonb_exists(l.photos, p.id))
      and not exists (select 1 from link_cars c where c.id = p.car and (c.owner = p.user_id and p.id in (select o.id from link_photos o where o.car = p.car and o.user_id = p.user_id order by o.created desc limit 6)
        or exists (select 1 from link_listings l where l.car = c.id and l.buyer = c.owner and jsonb_exists(l.photos, p.id))))`],
    ["delete from link_reports where created < now() - interval '90 days'"]])
}
