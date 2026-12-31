// Leonida Link VI: friends, messages, the bank and the cars, over HTTP as the page and the game ask for them.
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { serve } from '../tools/dev.mjs'
import { open } from '../lib/db.mjs'
import { create, login, sha } from '../lib/auth.mjs'
import { jpeg, LIMITS, sweep } from '../lib/leonida.mjs'
let S, d
before(async () => { S = await serve(); d = await open() })
after(() => S.server.close())
// a JPEG's bones: what the site looks at, and nothing in it
export const fake = (w = 960, h = 540, extra = []) => Uint8Array.from([0xff, 0xd8, ...extra, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 34, 0, 2, 17, 1, 3, 17, 1, 0xff, 0xda, 0, 12, 3, 1, 0, 2, 17, 3, 17, 0, 63, 0, ...randomBytes(300).map(b => b & 0x7f), 0xff, 0xd9])
let n = 0
async function player(admin = false) {
  const name = 'player_' + ++n, { user } = await create(name, null), key = randomBytes(32).toString('hex'), save = randomBytes(16).toString('hex'), cookie = 'vi_s=' + await login(user)
  await d.q('insert into phones (token, user_id) values ($1, $2)', [sha(key), user.id])
  if (admin) await d.q('update users set admin = true where id = $1', [user.id])
  const ask = async (path, body, headers) => { const r = await fetch(S.at + path, { method: 'POST', headers, body }); return { code: r.status, ...await r.json() } }
  const x = { name, id: user.id, save, cookie, key,
    web: (act, f = {}) => ask('/api/leonida/' + act, JSON.stringify(f), { cookie, origin: S.at, 'content-type': 'application/json' }),
    // what the DMV charges is not what most of these tests are about: unless x.pays, somebody else pays it
    game: async (act, f = {}) => {
      const go = () => ask('/api/game/leonida/' + act, JSON.stringify(f), { authorization: 'Bearer ' + key }); if (x.pays || !['car', 'bring'].includes(act)) return go()
      await d.q('update link_people set money = money + 1000000 where user_id = $1', [user.id]); await d.q('delete from limits where key = $1', ['ll new ' + user.id])
      const r = await go(), model = act === 'car' ? f.car.model : r.car?.model, fee = r.code !== 200 ? 0 : model === 'sanchez' ? LIMITS.fees.bike : LIMITS.fees.car
      await d.q('update link_people set money = money - 1000000 + $2::int where user_id = $1', [user.id, fee]); await d.q("delete from link_money where user_id = $1 and what like 'Portal to %'", [user.id]); return r
    },
    photo: async car => (await ask('/api/game/leonida/photo' + (car ? '?car=' + car : ''), fake(), { authorization: 'Bearer ' + key })).photo,
    see: async (id, as = { cookie }) => (await fetch(`${S.at}/api/leonida/photo/${id}`, { headers: as })).status,
    money: async () => (await x.web('state')).me.money,
    // puts money in the way the game does: asks for it, takes it out of the wallet, says so
    fill: async amount => { await x.game('topup', { save, amount }); const s = await x.game('state', { seq: 0 }), o = s.ops.at(-1); await x.game('done', { save, seq: o.seq, ok: true }) } }
  assert.equal((await x.game('save', { save, name: 'Slot 1' })).code, 200)
  return x
}
const friends = async (a, b) => { assert.equal((await a.web('add', { name: b.name })).code, 200); assert.equal((await b.game('yes', { name: a.name })).code, 200) }
const total = async () => (await d.q('select coalesce(sum(money), 0)::int as n from link_people'))[0].n
const ledger = async x => (await d.q('select coalesce(sum(amount), 0)::int as n from link_money where user_id = $1', [x.id]))[0].n

test('nobody gets in without an account, and the page cannot do what only a game can', async () => {
  const r = await fetch(S.at + '/api/leonida/state', { method: 'POST', headers: { origin: S.at, 'content-type': 'application/json' }, body: '{}' }); assert.equal(r.status, 401)
  assert.equal((await fetch(S.at + '/api/game/leonida/state', { method: 'POST', headers: { authorization: 'Bearer ' + 'a'.repeat(64) }, body: '{}' })).status, 401)
  const a = await player()
  for (const act of ['topup', 'withdraw', 'done', 'save', 'car', 'constructor']) assert.equal((await a.web(act, { save: a.save, amount: 5 })).code, 404, act)
  assert.equal((await fetch(S.at + '/api/leonida/state', { method: 'POST', headers: { cookie: a.cookie, origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' })).status, 403)
})
test('friends: asked, accepted, blocked', async () => {
  const [a, b, c] = [await player(), await player(), await player()]
  assert.match((await a.web('say', { name: b.name, body: 'hi' })).error, /not friends/)
  await a.web('add', { name: b.name.toUpperCase() }); assert.deepEqual((await b.web('state')).asks.map(x => x.name), [a.name]); assert.match((await a.web('yes', { name: b.name })).error, /gone/)
  await b.web('yes', { name: a.name }); assert.equal((await a.web('state')).friends[0].name, b.name)
  await a.web('add', { name: c.name }); assert.match((await c.web('add', { name: a.name })).said, /are friends/)
  await b.web('block', { name: a.name }); assert.equal((await a.web('state')).friends.length, 1); assert.match((await a.web('add', { name: b.name })).error, /no player/)
  await a.web('block', { name: b.name }); await a.web('remove', { name: b.name }); assert.match((await a.web('add', { name: b.name })).error, /no player/, 'only who blocked can unblock')
  await b.web('remove', { name: a.name }); assert.equal((await a.web('add', { name: b.name })).code, 200)
  assert.match((await a.web('add', { name: a.name })).error, /That is you/)
})
test('messages and photos reach the friend and nobody else, and the bell rings', async () => {
  const [a, b, c] = [await player(), await player(), await player()]; await friends(a, b)
  const bell = (await b.web('state')).me.bell, rev = async () => (await (await fetch(`${S.at}/api/leonida/bell/${bell}`)).json()).n, was = await rev()
  await a.web('say', { name: b.name, body: 'look\nat\u202e this' }); assert.ok(await rev() > was)
  const pic = await a.photo(); assert.match(pic, /^[0-9a-f]{32}$/); assert.equal(await b.see(pic), 404)
  assert.match((await b.web('say', { name: a.name, photo: pic })).error, /not yours/)
  await a.game('say', { name: b.name, photo: pic })
  assert.deepEqual([await a.see(pic), await b.see(pic), await c.see(pic), await c.see(pic, {})], [200, 200, 404, 404])
  assert.equal((await fetch(`${S.at}/api/game/leonida/photo/${pic}`, { headers: { authorization: 'Bearer ' + b.key } })).headers.get('content-type'), 'image/jpeg')
  let s = await b.web('state'); assert.deepEqual([s.friends[0].fresh, s.friends[0].last], [2, 'Photo'])
  const t = await b.web('thread', { name: a.name }); assert.deepEqual(t.messages.map(m => [m.me, m.kind, m.body]), [[false, 'text', 'look at  this'], [false, 'photo', '']]); assert.equal((await b.web('state')).friends[0].fresh, 0)
  assert.match((await c.web('thread', { name: a.name })).error, /not friends/)
  assert.equal((await b.web('state')).friends[0].on, false); await fetch(`${S.at}/api/leonida/here/${(await a.web('state')).me.bell}`); assert.equal((await b.web('state')).friends[0].on, true)
})
test('only pictures of the size the game makes, with nothing else in them', () => {
  assert.ok(jpeg(fake())); assert.ok(!jpeg(fake(961))); assert.ok(!jpeg(fake(960, 540, [0xff, 0xe1, 0, 4, 1, 2])), 'EXIF'); assert.ok(!jpeg(fake(960, 540, [0xff, 0xfe, 0, 4, 60, 62])), 'a comment'); assert.ok(!jpeg(fake().slice(0, -2)))
  assert.ok(!jpeg(new Uint8Array(LIMITS.price))); assert.ok(!jpeg(new Uint8Array(0)))
})
test('money in, between friends, and out', async () => {
  const [a, b] = [await player(), await player()]; await friends(a, b); const t = await total()
  await a.game('topup', { save: a.save, amount: 1000 }); assert.equal(await a.money(), 0, 'not before the wallet has paid'); let s = await a.game('state', { seq: 0 }); assert.deepEqual(s.ops, [{ seq: 1, kind: 'in', amount: 1000, state: 'new' }])
  assert.equal((await a.game('state', { seq: 1 })).ops.length, 1, 'the save has it, the site never heard: it comes again')
  await a.game('done', { save: a.save, seq: 1, ok: true }); await a.game('done', { save: a.save, seq: 1, ok: true }); assert.equal(await a.money(), 1000, 'once'); assert.equal((await a.game('state', { seq: 1 })).ops.length, 0)
  assert.equal((await a.web('send', { name: b.name, amount: 300, note: 'gas' })).code, 200); assert.deepEqual([await a.money(), await b.money()], [700, 300])
  for (const amount of [0, -5, 1.5, '5', 1e12, null]) assert.equal((await a.web('send', { name: b.name, amount })).code, 400, String(amount))
  assert.match((await a.web('send', { name: b.name, amount: 701 })).error, /not have that much/); assert.equal(await total() - t, 1000)
  await b.web('ask', { name: a.name, amount: 200, note: 'you owe me' }); const m = (await a.web('thread', { name: b.name })).messages.at(-1); assert.deepEqual([m.kind, m.state], ['ask', 'open'])
  assert.match((await b.web('answer', { id: m.id, yes: true })).error, /answered/); const both = await Promise.all([a.web('answer', { id: m.id, yes: true }), a.game('answer', { id: m.id, yes: true })]); assert.equal(both.filter(r => r.code === 200).length, 1); assert.equal(await b.money(), 500)
  await b.game('withdraw', { save: b.save, amount: 500 }); assert.equal(await b.money(), 0); assert.match((await b.game('withdraw', { save: b.save, amount: 1 })).error, /not have/)
  assert.equal(await ledger(a), await a.money()); assert.equal(await ledger(b), 0)
  assert.match((await a.game('topup', { save: a.save, amount: LIMITS.in })).error, /a day/)
})
test('sent many times at once, no more goes out than there is', async () => {
  const [a, b] = [await player(), await player()]; await friends(a, b); await a.fill(1000)
  await Promise.all(Array.from({ length: 12 }, () => a.web('send', { name: b.name, amount: 300 }))); assert.deepEqual([await a.money(), await b.money()], [100, 900])
})
test('an older save cannot make money twice', async () => {
  const a = await player(); await a.fill(5000); assert.equal(await a.money(), 5000)
  // the save from before the top-up: op 1 comes again; the wallet of that save has the money and pays
  assert.deepEqual((await a.game('state', { seq: 0 })).ops.map(o => [o.seq, o.state]), [[1, 'done']]); await a.game('done', { save: a.save, seq: 1, ok: true }); assert.equal(await a.money(), 5000)
  // or it does not have it: the bank takes it back, also below zero, and nothing can be spent
  await a.game('withdraw', { save: a.save, amount: 4000 }); await a.game('done', { save: a.save, seq: 1, ok: false }); assert.equal(await a.money(), -4000); await a.game('done', { save: a.save, seq: 1, ok: false }); assert.equal(await a.money(), -4000)
  // a withdrawal that arrived cannot be had back
  await a.game('done', { save: a.save, seq: 2, ok: true }); await a.game('done', { save: a.save, seq: 2, ok: false }); assert.equal(await a.money(), -4000); assert.equal(await ledger(a), -4000)
  assert.equal((await a.game('topup', { save: 'f'.repeat(32), amount: 5 })).code, 409)
})
test('one save for each account, another one after 30 days', async () => {
  const [a, b] = [await player(), await player()], next = randomBytes(16).toString('hex')
  assert.match((await a.game('save', { save: b.save, name: 'x' })).error, /You can change your save on/); await a.fill(900); await a.game('withdraw', { save: a.save, amount: 400 })
  await d.q("update link_people set save_since = now() - interval '31 days' where user_id = $1", [a.id]); assert.match((await a.game('save', { save: b.save, name: 'x' })).error, /Another account/)
  assert.equal((await a.game('save', { save: next, name: 'Slot 2' })).code, 200); assert.equal(await a.money(), 900, 'what had not arrived came back')
  assert.match((await a.game('save', { save: a.save, name: 'x' })).error, /You can change/); assert.equal((await a.game('topup', { save: a.save, amount: 5 })).code, 409)
  await d.q("update link_people set save_since = now() - interval '31 days' where user_id = $1", [a.id]); await a.game('save', { save: a.save, name: 'Slot 1' }); await a.game('topup', { save: a.save, amount: 5 }); assert.deepEqual((await a.game('state', { seq: 2 })).ops.map(o => o.seq), [3], 'the numbers go on')
})
const CAR = { model: 'sultan', mods: [0xfdb508cb, 123456], engine: 0.9, body: 1, dirt: 0.2 }
async function selling(a, price = 1000) { const { car } = await a.game('car', { save: a.save, car: CAR }), pic = await a.photo(car), r = await a.game('sell', { car, price, photos: [pic], note: 'Runs well' }); assert.equal(r.code, 200, r.error); return { car, pic, id: r.listing } }
test('a car: kept, photographed, sold', async () => {
  const [a, b, c] = [await player(), await player(), await player()]; await b.fill(1500)
  for (const x of [{ model: 'nope' }, { model: 'freight' }, { model: 'bmx' }, { model: 'dodo' }, { model: 'blazer4' }, { model: 'dinghy' }, { model: '__proto__' }, { ...CAR, mods: [1, -1] }, { ...CAR, mods: 'x' }]) assert.equal((await a.game('car', { save: a.save, car: x })).code, 400)
  const { car, pic, id } = await selling(a); assert.match((await a.game('sell', { car, price: 5, photos: [pic] })).error, /already/)
  const free = await a.photo(); assert.match((await a.game('sell', { car, price: 5, photos: [free] })).error, /another car/); assert.match((await a.game('sell', { car, price: 5, photos: [] })).error, /1 to 6/)
  const m = (await b.web('market', { find: 'SULTAN' })).listings.find(l => l.id === id); assert.deepEqual([m.price, m.photos, m.car.model, m.car.mods, m.by.name, m.mine], [1000, [pic], 'sultan', undefined, a.name, false]); assert.equal(await c.see(pic), 200)
  assert.equal((await b.web('market', { find: 'zzz' })).listings.length, 0); assert.match((await b.web('buy', { id, price: 900 })).error, /price changed/); assert.match((await c.web('buy', { id, price: 1000 })).error, /enough money/); assert.equal((await b.web('one', { id })).code, 200, 'still there')
  const r = await Promise.all([b.web('buy', { id, price: 1000 }), b.game('buy', { id, price: 1000 }), b.web('buy', { id, price: 1000 })]); assert.equal(r.filter(x => x.code === 200).length, 1)
  assert.deepEqual([await a.money(), await b.money()], [1000, 500]); const s = await b.web('state'); assert.deepEqual([s.cars[0].id, s.cars[0].hands, s.cars[0].listing], [car, 2, null]); assert.equal((await a.web('state')).cars.length, 0)
  assert.equal(await c.see(pic), 404, 'its photos are not for everyone any more'); assert.equal(await b.see(pic), 200); assert.match((await a.game('scrap', { car })).error, /not yours/)
})
test('offers: money, a car, or both; taken once', async () => {
  const [a, b, c] = [await player(), await player(), await player()]; await b.fill(800); await c.fill(800); const { id, car } = await selling(a), mine = (await b.game('car', { save: b.save, car: { ...CAR, model: 'sanchez' } })).car
  assert.match((await b.web('offer', { id, amount: 0 })).error, /Offer money/); assert.match((await b.web('offer', { id, amount: 900 })).error, /that much/); assert.match((await c.web('offer', { id, amount: 1, car: mine })).error, /not yours/); assert.match((await a.web('offer', { id, amount: 1 })).error, /your own/)
  await b.web('offer', { id, amount: 700 }); await b.web('offer', { id, amount: 500, car: mine }); await c.web('offer', { id, amount: 750 }); const l = (await a.web('state')).offers; assert.equal(l.length, 2); const o = l.find(x => x.name === b.name); assert.equal(o.swap, 'Maibatsu Sanchez')
  assert.match((await c.web('take', { id: o.id })).error, /gone/); const r = await Promise.all(l.map(x => a.web('take', { id: x.id }))); assert.equal(r.filter(x => x.code === 200).length, 1)
  const [sa, sb, sc] = [await a.web('state'), await b.web('state'), await c.web('state')]; const won = r[l.indexOf(o)].code === 200
  assert.equal(sa.me.money + sb.me.money + sc.me.money, 1600); assert.equal(sa.offers.length, 0); assert.deepEqual((won ? sb : sc).cars.map(x => x.id).includes(car), true); assert.equal(sa.cars.length, won ? 1 : 0)
  assert.equal((won ? sc : sb).sent[0].status, 'no')
})
test('an offer whose money or car is gone changes nothing', async () => {
  const [a, b, c] = [await player(), await player(), await player()]; await friends(b, c); await b.fill(500); const { id, car } = await selling(a), mine = (await b.game('car', { save: b.save, car: CAR })).car
  await b.web('offer', { id, amount: 500, car: mine }); const o = (await a.web('state')).offers[0]; await b.web('send', { name: c.name, amount: 1 }); assert.match((await a.web('take', { id: o.id })).error, /did not go through/)
  const s = await a.web('state'); assert.deepEqual([s.cars[0].id, s.cars[0].listing.id, s.me.money, s.offers.length], [car, id, 0, 1])
  assert.equal((await a.web('price', { id, price: 450 })).code, 200); assert.equal((await a.web('unsell', { id })).code, 200); assert.equal((await b.web('state')).sent[0].status, 'no')
})
test('a report reaches who runs the site, who can take it away', async () => {
  const [a, b, boss] = [await player(), await player(), await player(true)]; await friends(a, b); await a.web('say', { name: b.name, body: 'something bad' }); const m = (await b.web('thread', { name: a.name })).messages[0]
  assert.equal((await a.web('report', { message: m.id })).code, 200); await b.web('report', { message: m.id }); await b.web('report', { message: m.id })
  const page = await (await fetch(S.at + '/dashboard/leonida', { headers: { cookie: boss.cookie } })).text(); assert.equal(page.split('something bad').length, 2); assert.equal((await fetch(S.at + '/dashboard/leonida', { headers: { cookie: a.cookie } })).status, 404)
  const [r] = await d.q('select id from link_reports'), act = x => fetch(S.at + '/api/leonida', { method: 'POST', headers: { cookie: x.cookie, origin: S.at, 'content-type': 'application/json' }, body: JSON.stringify({ id: String(r.id), what: 'remove' }) })
  assert.equal((await act(b)).status, 403); assert.equal((await act(boss)).status, 200); assert.equal((await b.web('thread', { name: a.name })).messages.length, 0)
})
test('money goes in and out of BuckMe too, and the game hears which', async () => {
  const a = await player(), op = async () => (await a.game('state', { seq: 0 })).ops.at(-1), done = (o, ok) => a.game('done', { save: a.save, seq: o.seq, ok }), what = async () => (await a.web('state')).money[0]?.what
  await a.game('topup', { save: a.save, amount: 900, where: 'buckme' }); let o = await op(); assert.deepEqual([o.kind, o.amount], ['in_buckme', 900]); await done(o, true); assert.deepEqual([await a.money(), await what()], [900, 'From your BuckMe'])
  await a.game('withdraw', { save: a.save, amount: 400, where: 'buckme' }); o = await op(); assert.deepEqual([o.kind, await a.money(), await what()], ['out_buckme', 500, 'To your BuckMe']); await done(o, false); assert.deepEqual([await a.money(), await what()], [900, 'Back in your bank'])
  await a.game('withdraw', { save: a.save, amount: 100 }); o = await op(); assert.deepEqual([o.kind, await what()], ['out', 'To your cash']); await done(o, true); assert.equal(await a.money(), 800)
  await done({ seq: 1 }, false); assert.deepEqual([await a.money(), await ledger(a)], [-100, -100], 'an older save without what was paid in')
  assert.match((await a.game('topup', { save: a.save, amount: LIMITS.in, where: 'cash' })).code + '', /200/)
  assert.match((await a.game('topup', { save: a.save, amount: LIMITS.in, where: 'buckme' })).error, /a day/, 'one limit for both')
})
test('a car shows its photos when it is not for sale too, also to who bought it, and they stay', async () => {
  const [a, b] = [await player(), await player()]; await b.fill(2000); const { car, pic, id } = await selling(a), of = async x => (await x.web('state')).cars.find(c => c.id === car)
  assert.deepEqual((await of(a)).photos, [pic]); await a.web('unsell', { id }); let c = await of(a); assert.deepEqual([c.listing, c.photos, c.shots], [null, [pic], [pic]])
  const again = (await a.web('sell', { car, price: 900, photos: c.shots, note: '' })).listing; await b.web('buy', { id: again, price: 900 }); c = await of(b); assert.deepEqual([c.photos, c.shots], [[pic], []]); assert.equal(await b.see(pic), 200)
  await d.q("update link_photos set created = now() - interval '40 days' where id = $1", [pic]); await sweep(); assert.equal(await b.see(pic), 200)
  assert.equal((await b.web('scrap', { car })).code, 200); await sweep(); assert.equal(await b.see(pic), 404)
})
test('a private trade: cars and money change hands at once, or nothing does', async () => {
  const [a, b, c] = [await player(), await player(), await player()]; await friends(a, b); await a.fill(3000); await b.fill(500)
  const own = async (x, model) => (await x.game('car', { save: x.save, car: { ...CAR, model } })).car, mine = await own(a, 'sanchez'), theirs = await own(b, 'sultan'), third = await own(b, 'banshee'), pic = await b.photo(theirs)
  const l = await a.web('cars', { name: b.name }); assert.deepEqual([l.cars.map(x => x.id), l.cars[1].photos], [[third, theirs], [pic]]); assert.equal(await a.see(pic), 200, 'a friend sees it'); assert.equal(await c.see(pic), 404); assert.match((await c.web('cars', { name: b.name })).error, /not friends/)
  for (const [f, why] of [[{ amount: 5 }, /needs a car/], [{ give: theirs }, /not at the DMV/], [{ want: mine }, /does not have/], [{ want: theirs, amount: 3001 }, /that much/], [{ want: theirs, amount: 1.5 }, /Between/], [{ want: 'x' }, /not right/]]) assert.match((await a.web('trade', { name: b.name, ...f })).error, why)
  assert.match((await c.web('trade', { name: b.name, want: theirs })).error, /not friends/)
  assert.equal((await a.game('trade', { name: b.name, want: theirs, give: mine, amount: 1000 })).code, 200)
  const s = await b.web('state'), [t] = s.trades; assert.deepEqual([t.me, t.name, t.amount, t.give.name, t.want.id, s.friends[0].last], [false, a.name, 1000, 'Maibatsu Sanchez', theirs, 'Offered a trade']); assert.ok(!JSON.stringify(await a.web('thread', { name: b.name })).includes('"model"'))
  const m = (await b.web('thread', { name: a.name })).messages.at(-1); assert.deepEqual([m.kind, m.body, m.want.photo, m.state], ['trade', '', pic, 'open']); assert.match((await c.web('deal', { id: m.id, yes: true })).error, /over/)
  const r = await Promise.all([b.web('deal', { id: m.id, yes: true }), b.game('deal', { id: m.id, yes: true })]); assert.equal(r.filter(x => x.code === 200).length, 1)
  assert.deepEqual([await a.money(), await b.money(), await ledger(a), await ledger(b)], [2000, 1500, 2000, 1500]); const of = async x => (await x.web('state')).cars.map(c => c.id).sort((x, y) => x - y); assert.deepEqual([await of(a), await of(b)], [[theirs], [mine, third]]); assert.equal((await a.web('state')).trades[0].state, 'yes')
  // money the other way, taken back, refused
  await b.web('trade', { name: a.name, give: third, amount: -800 }); const last = async x => (await x.web('thread', { name: x === a ? b.name : a.name })).messages.at(-1); await b.web('deal', { id: (await last(b)).id, yes: true }); assert.equal((await last(b)).state, 'off', 'nobody accepts their own')
  await b.web('trade', { name: a.name, give: third, amount: -800 }); await a.web('deal', { id: (await last(a)).id, yes: false }); assert.equal((await last(a)).state, 'no'); await b.web('trade', { name: a.name, give: third, amount: -800 }); await a.web('deal', { id: (await last(a)).id, yes: true }); assert.deepEqual([await a.money(), await b.money(), (await of(a)).length], [1200, 2300, 2])
  // the car went on sale, or the money is gone: nothing moves
  await b.web('trade', { name: a.name, give: mine, amount: -1000 }); const p = await b.photo(mine), { listing } = await b.game('sell', { car: mine, price: 5, photos: [p] }); assert.match((await a.web('deal', { id: (await last(a)).id, yes: true })).error, /did not go through/); await b.web('unsell', { id: listing })
  await a.web('send', { name: b.name, amount: 900 }); const x = (await a.web('state')).trades.find(t => t.state === 'open'); assert.match((await a.web('deal', { id: x.id, yes: true })).error, /did not go through/); assert.deepEqual([await a.money(), await of(b)], [300, [mine]])
  await b.web('remove', { name: a.name }); assert.match((await a.web('deal', { id: x.id, yes: true })).error, /not friends/)
})
test('a car leaves for its owner’s universe once, and comes back as it is', async () => {
  const [a, b] = [await player(), await player()]; await friends(a, b); await b.fill(500)
  const pics = [await a.photo(), await a.photo()], { car } = await a.game('car', { save: a.save, car: CAR, photos: pics }), of = async x => (await x.web('state')).cars.find(c => c.id === car); assert.deepEqual([(await of(a)).shots, (await of(a)).out], [pics, false])
  assert.equal((await a.game('car', { save: a.save, car: CAR, photos: [await b.photo()] })).code, 400, 'photos of somebody else'); assert.equal((await a.web('bring', { save: a.save, id: car })).code, 404)
  // not while it is for sale; and what was offered with it ends
  const l = (await a.game('sell', { car, price: 300, photos: pics })).listing; assert.match((await a.game('bring', { save: a.save, id: car })).error, /for sale/); await b.web('buy', { id: l, price: 300 })
  await a.web('trade', { name: b.name, want: car, amount: 100 }); const open = (await b.web('state')).trades.find(t => t.state === 'open')
  const r = await Promise.all([b.game('bring', { save: b.save, id: car }), b.game('bring', { save: b.save, id: car })]), won = r.filter(x => x.code === 200); assert.equal(won.length, 1); assert.deepEqual([won[0].car.mods, won[0].car.model, won[0].car.dirt.toFixed(1)], [CAR.mods, 'sultan', '0.2'])
  assert.equal((await of(b)).out, true); assert.match((await b.web('deal', { id: open.id, yes: true })).error, /did not go through/); assert.match((await b.game('sell', { car, price: 5, photos: [await b.photo(car)] })).error, /not at the DMV/)
  assert.match((await b.web('trade', { name: a.name, give: car })).error, /not at the DMV/); assert.equal((await a.web('cars', { name: b.name })).cars.length, 0); const other = await selling(a); assert.match((await b.web('offer', { id: other.id, amount: 0, car })).error, /not at the DMV/)
  // it did not get there, then it did; back in with a new look
  await b.game('stay', { save: b.save, id: car }); assert.equal((await of(b)).out, false); assert.deepEqual((await b.game('bring', { save: b.save, id: car })).car.mods, CAR.mods)
  const look = { ...CAR, mods: [77, 78], dirt: 0.5 }; assert.match((await a.game('car', { save: a.save, id: car, car: look })).error, /not the car/); assert.match((await b.game('car', { save: b.save, id: car, car: { ...look, model: 'sanchez' } })).error, /not the car/)
  assert.equal((await b.game('car', { save: b.save, id: car, car: look })).car, car); assert.deepEqual([(await of(b)).out, (await of(b)).hands, (await of(b)).dirt], [false, 2, 0.5]); assert.match((await b.game('car', { save: b.save, id: car, car: look })).error, /not the car/)
  assert.deepEqual((await b.game('bring', { save: b.save, id: car })).car.mods, look.mods); assert.equal((await b.game('scrap', { car })).code, 200)
})
test('the market by kind, a friend’s cars for sale, the week, and no way around a full DMV', async () => {
  const [a, b, c] = [await player(), await player(), await player()]; await friends(a, b); await b.fill(90000)
  const put = async (x, model) => { const car = (await x.game('car', { save: x.save, car: { ...CAR, model } })).car, pic = await x.photo(car); return { car, listing: (await x.game('sell', { car, price: 70, photos: [pic] })).listing } }
  const bike = await put(a, 'sanchez'), car = await put(a, 'banshee'), ids = async kind => (await b.web('market', { kind })).listings.filter(l => l.by.name === a.name).map(l => l.id)
  assert.deepEqual([await ids('bikes'), await ids('cars'), await ids('nope')], [[bike.listing], [car.listing], [car.listing, bike.listing]]); assert.deepEqual((await b.web('market', { kind: 'bikes', find: 'banshee' })).listings, [])
  assert.deepEqual((await b.web('cars', { name: a.name })).sale.map(l => [l.id, l.mine]), [[car.listing, false], [bike.listing, false]])
  await b.web('buy', { id: bike.listing, price: 70 }); const w = (await b.web('state')).week; assert.equal(w.length, 7); assert.deepEqual([w[0], w[6]], [{ up: 90000, down: 70 }, { up: 0, down: 0 }])
  await b.web('offer', { id: car.listing, amount: 60 }); await d.q(`insert into link_cars (owner, model) select $1, 'sultan' from generate_series(1, ${LIMITS.cars})`, [b.id])
  const o = (await a.web('state')).offers[0]; assert.match((await a.web('take', { id: o.id })).error, /no room left/); assert.equal((await a.web('state')).cars.length, 1)
  await c.fill(500); await a.web('block', { name: c.name }); assert.match((await c.web('buy', { id: car.listing, price: 70 })).error, /not for sale/)
  // one from before that is neither a car nor a motorcycle
  const [old] = await d.q("insert into link_cars (owner, model) values ($1, 'bmx') returning id", [c.id]); assert.match((await c.web('sell', { car: old.id, price: 5, photos: [await c.photo(old.id)] })).error, /Only cars and motorcycles/); assert.equal((await c.web('scrap', { car: old.id })).code, 200)
})
test('the DMV charges: portals each way, trackers, and three new cars in half an hour', async () => {
  const a = await player(); a.pays = true; const put = (more = {}, f = {}) => a.game('car', { save: a.save, car: { ...CAR, ...more }, ...f }), top = async () => (await a.web('state')).money.slice(0, 2).map(m => [m.what, m.amount, m.note])
  const { fees } = LIMITS, S0 = await a.web('state'); assert.deepEqual([S0.limits.fees, S0.limits.newCars, S0.fresh], [{ car: 500, bike: 250, tracker: [0, 500, 2000, 5000] }, 3, { left: 3, wait: 0 }])
  assert.match((await put()).error, /That is \$500, and your bank has \$0/); await a.fill(2499); assert.match((await put({ tracker: 2 })).error, /\$2,500/); assert.deepEqual([(await a.web('state')).fresh.left, (await a.web('state')).cars.length], [3, 0], 'refused: not counted')
  await a.fill(20001); const { car } = await put({ tracker: 2 }); assert.equal(await a.money(), 20000); assert.deepEqual((await top()).sort(), [['Advanced tracker', -2000, 'Emperor Sultan'], ['Portal to the DMV', -500, 'Emperor Sultan']].map(m => [m[0], m[1], S0 && m[2]]).sort((x, y) => x[0] < y[0] ? -1 : 1))
  // out, and it never got there: paid back once
  await a.game('bring', { save: a.save, id: car }); assert.equal(await a.money(), 19500); await Promise.all([1, 2].map(() => a.game('stay', { save: a.save, id: car, never: true }))); await a.game('stay', { save: a.save, id: car, never: true }); assert.equal(await a.money(), 20000); assert.equal((await top())[0][0], 'Portal, paid back')
  // out, and lost there: the next time costs again. Back as the same one: the portal, and it is no new one
  await a.game('bring', { save: a.save, id: car }); await a.game('stay', { save: a.save, id: car }); await a.game('bring', { save: a.save, id: car }); assert.equal(await a.money(), 19000); assert.equal((await put({ tracker: 1 }, { id: car })).car, car); assert.equal(await a.money(), 18000); assert.equal((await a.web('state')).fresh.left, 2)
  await a.game('stay', { save: a.save, id: car, never: true }); assert.equal(await a.money(), 18000, 'it is at the DMV')
  // their game has it by itself: no portal; sold there: one brings it back, once, also with an empty bank
  await a.game('bring', { save: a.save, id: car, itself: true }); assert.equal(await a.money(), 18000); await a.game('stay', { save: a.save, id: car, sold: true }); await a.game('stay', { save: a.save, id: car, sold: true }); assert.equal(await a.money(), 17500)
  // three new ones, a fourth not, not even at once; one that was sold in the game is never left behind
  assert.equal((await put({ model: 'sanchez', tracker: 9 })).code, 200); assert.equal(await a.money(), 17250); const r = await Promise.all([put(), put(), put()]); assert.equal(r.filter(x => x.code === 200).length, 1); assert.equal(await a.money(), 16750); assert.match((await put()).error, /3 new ones every 30 minutes. Next one in (29|30) min/)
  const f = (await a.web('state')).fresh; assert.equal(f.left, 0); assert.ok(f.wait > 1700 && f.wait <= 1800); await a.game('withdraw', { save: a.save, amount: 16750 }); assert.equal((await put({ tracker: 3 }, { sold: true })).code, 200); assert.equal(await a.money(), -5500); assert.equal((await a.web('state')).cars.length, 4)
  await d.q("update limits set until = now() - interval '1 second' where key = $1", ['ll new ' + a.id]); assert.deepEqual((await a.web('state')).fresh, { left: 3, wait: 0 }); assert.match((await put()).error, /your bank has -\$5,500/); await a.fill(6000); assert.equal((await put()).code, 200); assert.equal((await a.web('state')).fresh.left, 2)
  assert.equal(await a.money(), 0); assert.equal(await ledger(a), 0)
})
test('the page and what is put on the home screen carry the code of the game, and nothing else', async () => {
  const get = async p => (await fetch(S.at + p)).text(), app = async p => JSON.parse(await get(p))
  assert.equal((await app('/leonida.webmanifest')).start_url, '/leonida?app=1'); assert.equal((await app('/leonida.webmanifest?code=ABCD2345')).start_url, '/leonida?app=1&code=ABCD2345'); assert.equal((await app('/leonida.webmanifest?code=%22%3Ex')).start_url, '/leonida?app=1')
  assert.match(await get('/leonida?code=ABCD2345'), /webmanifest\?code=ABCD2345"/); assert.ok(!(await get('/leonida?code="><b>')).includes('<b>'))
  const a = await player(); await d.q("insert into news (title, body, until) values ('Hello', 'World', now() + interval '1 day')"); assert.equal((await a.web('state')).news[0].title, 'Hello'); assert.equal((await a.game('state')).news, undefined); await d.q('delete from news')
})
test('a photo can go', async () => {
  const [a, b] = [await player(), await player()], pic = await a.photo(); assert.match((await b.web('unphoto', { photo: pic })).error, /in a chat/); await a.web('unphoto', { photo: pic }); assert.equal(await a.see(pic), 404); await friends(a, b); const sent = await a.photo(); await a.web('say', { name: b.name, photo: sent }); assert.match((await a.web('unphoto', { photo: sent })).error, /in a chat/)
})
test('an account that leaves takes its things along, and old things go', async () => {
  const [a, b] = [await player(), await player()]; await friends(a, b); await selling(a); const pic = await b.photo(); await d.q("update link_photos set created = now() - interval '40 days' where user_id = any($1::int[])", [[a.id, b.id]]); await sweep()
  assert.equal(await b.see(pic), 404); assert.equal((await b.web('market')).listings.some(l => l.by.name === a.name), true); await d.q('delete from users where id = $1', [a.id])
  assert.equal((await b.web('state')).friends.length, 0); assert.equal((await b.web('market')).listings.some(l => l.by.name === a.name), false)
})
