// A player who is not one, to try Leonida Link alone: it answers what is written to it, buys, sells, sends and asks.
// Only for who runs the site, and nobody else sees it, its cars or its messages. What it does goes through the same
// functions as what a person does; only its money comes from nowhere.
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { open } from './db.mjs'
import { create } from './auth.mjs'
import { acts, person, BOT, CARS, isNo } from './leonida.mjs'
const q = async (text, p) => (await open()).q(text, p)
const bot = async () => (await q('select id, name, shown, avatar from users where name = $1', [BOT]))[0]
const pick = l => l[Math.floor(Math.random() * l.length)]
const both = (...r) => [...new Set(r.flatMap(x => x?.rings ?? []))]
const refuse = text => { const e = new Error(text); e.practice = true; throw e }
export const wrong = e => !!e.practice
async function rich(b, n) { // enough for what it is about to pay
  const p = await person(b); if (p.money >= n) return
  await q('with p as (update link_people set money = money + $2 where user_id = $1) insert into link_money (user_id, amount, what) values ($1, $2, $3)', [b.id, n - p.money, 'Test money'])
}
async function photo(b, car = null) {
  const id = randomBytes(16).toString('hex'), data = readFileSync(new URL('./practice.jpg', import.meta.url)).toString('hex')
  await q("insert into link_photos (id, user_id, car, data) values ($1, $2, $3, decode($4, 'hex'))", [id, b.id, car, data]); return id
}
// Its cars come from nowhere: they are known by having been made at 777 millionths past midnight, whoever has them later.
const newCar = async b => (await q("insert into link_cars (owner, model, engine, body, dirt, created) values ($1, $2, 0.95, 0.9, 0.1, date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' + interval '777 microseconds') returning id, model", [b.id, pick(['banshee', 'sultan', 'tulip', 'sanchez'].filter(m => CARS[m]))]))[0]
const MADE = "(c.created at time zone 'UTC')::time = time '00:00:00.000777'"
const FREE = "(c.mods -> 'out') is null and not exists (select 1 from link_listings where car = c.id and status = 'up') and not exists (select 1 from link_offers where car = c.id and status = 'open')"
// Something it could trade: not for sale.
const spare = async b => (await q(`select c.id, c.model from link_cars c where owner = $1 and ${FREE} order by c.id limit 1`, [b.id]))[0] ?? newCar(b)
// Both sides of a payment are written at the same moment, so what went between the two is what has its opposite there.
async function undo(u, b) {
  await (await open()).many([
    [`with n as (select greatest(-coalesce(sum(m.amount), 0), -(select money from link_people where user_id = $2))::int as n from link_money m where m.user_id = $2 and exists (select 1 from link_money o where o.user_id = $1 and o.created = m.created and o.amount = -m.amount)),
      l as (insert into link_money (user_id, amount, what) select $2, n, 'Tests undone' from n where n <> 0) update link_people set money = money + (select n from n) where user_id = $2`, [b.id, u.id]],
    [`delete from link_cars c where owner in ($1, $2) and ${MADE}`, [b.id, u.id]],
    // back to who had it, and what went to and fro between the two does not count as an owner
    [`update link_cars c set owner = $2, hands = greatest(1, hands - (select count(*) from link_listings where car = c.id and status = 'sold' and seller in ($1, $2) and buyer in ($1, $2))
      - (select count(*) from link_offers o join link_listings l on l.id = o.listing where o.car = c.id and o.status = 'yes' and o.user_id in ($1, $2) and l.seller in ($1, $2))
      - (select count(*) from link_messages where kind = 'trade' and state = 'yes' and a = least($1::int, $2::int) and b = greatest($1::int, $2::int) and body like '%{"id":' || c.id || ',%'))::int where owner in ($1, $2)`, [b.id, u.id]],
    ['delete from users where id = $1', [b.id]]])
}
async function sell(b) {
  // one car for sale at a time is enough; what it got from the tester stays, to go back at the end
  await q(`delete from link_cars c where owner = $1 and ${MADE} and exists (select 1 from link_listings where car = c.id and seller = $1)`, [b.id])
  const c = await newCar(b); return acts.sell({ car: c.id, price: 5000, note: 'A car to try buying with. Offers under $2,500 are refused.', photos: [await photo(b, c.id)] }, b)
}
const mine = async (u, b) => (await q("select l.id, l.price from link_listings l where l.seller = $1 and l.status = 'up' order by l.id desc limit 1", [u.id]))[0] ?? refuse('Put one of your cars up for sale first.')
const DO = {
  write: (u, b) => acts.say({ name: u.name, body: pick(['Hey, are you around?', 'Nice car. Is it still for sale?', 'Meet me at the beach later.']) }, b),
  photo: async (u, b) => acts.say({ name: u.name, photo: await photo(b) }, b),
  gift: async (u, b) => { await rich(b, 1000); return acts.send({ name: u.name, amount: 1000, note: 'a test' }, b) },
  ask: (u, b) => acts.ask({ name: u.name, amount: 500, note: 'a test' }, b),
  offer: async (u, b) => { const l = await mine(u, b), n = Math.max(1, Math.round(l.price * 0.8)); await rich(b, n); return acts.offer({ id: l.id, amount: n }, b) },
  swap: async (u, b) => { const l = await mine(u, b), c = await newCar(b); return acts.offer({ id: l.id, amount: 0, car: c.id }, b) },
  buy: async (u, b) => { const l = await mine(u, b); await rich(b, l.price); return acts.buy({ id: l.id, price: l.price }, b) },
  trade: async (u, b) => { // for one of theirs that is not for sale, or for money
    const [c] = await q(`select c.id from link_cars c where owner = $1 and ${FREE} order by c.id desc limit 1`, [u.id]), mine = await newCar(b); await rich(b, 1500)
    return acts.trade({ name: u.name, give: mine.id, want: c?.id, amount: c ? 1500 : -1500 }, b)
  },
  sell: (u, b) => sell(b),
  request: async (u, b) => { await acts.remove({ name: u.name }, b); return acts.add({ name: u.name }, b) },
}
export async function act(f, u) {
  if (!u.admin) refuse('There is no such thing.')
  let b = await bot()
  if (f.what === 'start') {
    if (!b) { await create(BOT, null); await q("update users set shown = 'Test player', avatar = 'cat' where name = $1", [BOT]); b = await bot() }
    await person(u); await person(b)
    const [x, y] = u.id < b.id ? [u.id, b.id] : [b.id, u.id]
    await q("insert into link_friends (a, b, by_user, status) values ($1, $2, $3, 'friends') on conflict (a, b) do update set status = 'friends'", [x, y, b.id])
    await spare(b); const r = await sell(b), hi = await acts.say({ name: u.name, body: 'I am the test player. Write to me, send me money or a photo, ask me for money, or buy my car: I answer everything.' }, b)
    return { said: 'The test player is your friend, and has a car for sale.', rings: both(r, hi) }
  }
  if (!b) refuse('Start the test player first.')
  if (f.what === 'stop') { const rings = both(await acts.remove({ name: u.name }, b)); await undo(u, b); return { said: 'The tests are undone: your money and cars are as before.', rings } }
  if (!Object.hasOwn(DO, f.what)) refuse('There is no such thing.')
  return { said: 'The test player did it.', rings: both(await DO[f.what](u, b)) }
}
// After something the tester did: what the test player does about it.
export async function react(what, f, u, r) {
  if (!u.admin || !['say', 'send', 'ask', 'answer', 'offer', 'sell', 'trade', 'deal'].includes(what)) return []
  const b = await bot(); if (!b) return []
  const say = body => acts.say({ name: u.name, body }, b)
  try {
    if (what === 'deal') { const [m] = await q('select from_user, state from link_messages where id = $1', [f.id]); return m?.from_user === b.id ? both(await say(m.state === 'yes' ? 'Good trade. Enjoy it!' : 'No trade, then.')) : [] }
    if (what === 'trade') {
      if (String(f.name).toLowerCase() !== BOT) return []
      const [m] = await q("select id, amount from link_messages where from_user = $1 and kind = 'trade' and state = 'open' and (a = $2 or b = $2) order by id desc limit 1", [u.id, b.id]), yes = m.amount >= -10000
      if (yes) await rich(b, -m.amount)
      const r = await acts.deal({ id: m.id, yes }, b); await spare(b); return both(r, await say(yes ? 'Deal!' : 'I never pay more than $10,000 in a trade.'))
    }
    if (['say', 'send', 'ask'].includes(what)) {
      if (String(f.name).toLowerCase() !== BOT) return []
      if (what === 'say') return both(await say(f.photo ? 'Nice photo!' : `You wrote: ${String(f.body).slice(0, 200)}`))
      if (what === 'send') return both(await say(`Got your $${f.amount.toLocaleString('en-US')}. Thanks!`))
      const [m] = await q("select id, amount from link_messages where from_user = $1 and kind = 'ask' and state = 'open' and (a = $2 or b = $2) order by id desc limit 1", [u.id, b.id])
      await rich(b, m.amount); return both(await acts.answer({ id: m.id, yes: true }, b))
    }
    if (what === 'answer') { const [m] = await q('select from_user, state from link_messages where id = $1', [f.id]); return m?.from_user === b.id ? both(await say(m.state === 'paid' ? 'You paid. Thanks!' : 'You said no. Fine.')) : [] }
    if (what === 'sell') { const [x, y] = u.id < b.id ? [u.id, b.id] : [b.id, u.id]; return (await q("select 1 from link_friends where a = $1 and b = $2 and status = 'friends'", [x, y])).length ? both(await DO.offer(u, b)) : [] }
    const [o] = await q("select o.id, o.amount, o.car, l.price from link_offers o join link_listings l on l.id = o.listing where o.listing = $1 and o.user_id = $2 and l.seller = $3 and o.status = 'open'", [f.id, u.id, b.id])
    if (!o) return []
    return both(o.car || o.amount * 2 >= o.price ? await acts.take({ id: o.id }, b) : await acts.refuse({ id: o.id }, b))
  } catch (e) {
    if (!isNo(e)) console.error('practice', e.message)
    return both(await say(`I could not do that: ${isNo(e) ? e.message : 'something went wrong.'}`).catch(() => null))
  }
}
