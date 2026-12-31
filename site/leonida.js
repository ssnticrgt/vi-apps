// Leonida Link on somebody's own phone: the same friends, chats, market, garage and bank as in the game.
// Everything people wrote goes in as text, never as HTML.
// Light or dark: as the phone is, or always one of them.
const LOOK = { light: '#f1f1ed', dark: '#0c0c0d' }, metas = [...document.querySelectorAll('meta[name=theme-color]')], own = metas.map(m => m.content)
const look = () => { let k = null; try { k = localStorage.getItem('ll-look') } catch {} return Object.hasOwn(LOOK, k ?? '') ? k : null }
const paint = () => { const k = look(); if (k) document.documentElement.dataset.look = k; else delete document.documentElement.dataset.look; metas.forEach((m, i) => m.content = k ? LOOK[k] : own[i]) }
paint()
const root = document.getElementById('app'), bar = document.getElementById('tabs'), top_ = document.getElementById('top')
const h = (tag, set = {}, ...kids) => {
  const [name, ...cls] = tag.split('.'), x = document.createElement(name || 'div')
  if (cls.length) x.className = cls.join(' ')
  for (const [k, v] of Object.entries(set)) if (v === undefined || v === false || v === null) continue; else if (k.startsWith('on')) x.addEventListener(k.slice(2), v); else if (k in x && k !== 'list') x[k] = v; else x.setAttribute(k, v)
  x.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false && k !== ''))
  return x
}
const usd = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US')
const ago = d => { const s = (Date.now() - new Date(d)) / 1000; return !d ? '' : s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)} min` : s < 86400 ? `${Math.floor(s / 3600)} h` : s < 2592000 ? `${Math.floor(s / 86400)} d` : new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }
const day = d => new Date(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
// Lucide, ISC license: /img/lucide.txt
const ICONS = { share: 'M12 2v13M16 6l-4-4-4 4M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8', plus: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 12h8M12 8v8', menu: 'M11 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M11 19a1 1 0 1 0 2 0a1 1 0 1 0 -2 0', phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 18h.01', bell: 'M10.268 21a2 2 0 0 0 3.464 0M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326', friends: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75', dmv: 'M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35ZM6 18h12M6 14h12M6 22V10h12v12', bike: 'M2 16.5a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0M15.6 16.5a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0M8.4 16.5h4.4l3-6.5H9.5L7 12.5H3.5M12.8 6.5h2.4l3.4 10', check: 'M20 6 9 17l-5-5', no: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M4.9 4.9l14.2 14.2', trade: 'M0 0m2 9 3-3 3 3M13 18H7a2 2 0 0 1-2-2V6M0 0m22 15-3 3-3-3M11 6h6a2 2 0 0 1 2 2v10', next: 'M9 18l6-6-6-6', home: 'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', chats: 'M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719', market: 'M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05', garage: 'M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M9 17h6M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0', bank: 'M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4', back: 'M0 0m15 18-6-6 6-6', send: 'M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04zM20.7 3.3 9.34 14.66', photo: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2zM7 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M0 0m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21', more: 'M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0', friend: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M19 8L19 14M22 11L16 11', ask: 'M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17M0 0m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9M0 0m2 16 6 6M13.1 9a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0 -5.8 0M3 5a3 3 0 1 0 6 0a3 3 0 1 0 -6 0', link: 'M0 0m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13M0 0m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11M0 0m9 15 6-6', into: 'M17 7 7 17M17 17H7V7', out: 'M7 7h10v10M7 17 17 7', search: 'M0 0m21 21-4.34-4.34M3 11a8 8 0 1 0 16 0a8 8 0 1 0 -16 0', tag: 'M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42zM7 7.5a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0' }
const icon = k => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[k]); s.append(p); return s }
const face = (p, big) => h('span.face' + (big ? '.big' : ''), {}, h('img', { src: `/img/a/${p.face}.svg`, alt: '', width: 48, height: 48 }), p.on ? h('i', { title: 'Playing now' }) : null)
const photo = (id, alt = '') => h('img.photo', { src: '/api/leonida/photo/' + id, alt, loading: 'lazy', width: 960, height: 540 })
const button = (text, click, cls = '') => h('button.b' + cls, { type: 'button', onclick: click }, text)

let S = null, talk = { name: null, list: [], old: [] }, market = { list: null, more: false, find: '', kind: 'all', turn: 0 }, flow = 'all'
// The newest car for sale that was seen the last time: what came after it is new
const store = { get: k => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch {} } }
let seen = Number(store.get('ll-seen')) || 0
const isNew = l => seen > 0 && !l.mine && l.id > seen
const theirs = {} // name -> what a friend has at the DMV and for sale
const call = async (what, data = {}) => {
  try {
    const r = await fetch('/api/leonida/' + what, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })
    if (r.status === 401) { S = null; signIn(); return new Promise(() => {}) }
    return await r.json()
  } catch { return { error: 'No connection. Try again.' } }
}
const tell = text => { let t = document.getElementById('toast'); if (!t) { t = h('p', { id: 'toast', role: 'status' }); document.body.append(t) } t.textContent = text; t.hidden = false; clearTimeout(tell.t); tell.t = setTimeout(() => t.hidden = true, 3500) }
let busy = false
async function act(what, data) { // true when it went through
  if (busy) return false
  busy = true; document.body.classList.add('busy')
  const r = await call(what, data); busy = false; document.body.classList.remove('busy')
  if (r.error) tell(r.error); else if (r.said) tell(r.said)
  await load(); return !r.error
}
// ---- a panel from below: words, maybe a field, and buttons. Gives what was chosen, or null
function ask({ title, text = [], field, options }) {
  return new Promise(done => {
    const d = h('dialog', { 'aria-label': title, onclose: () => { d.remove(); done(d.answer ?? null) }, onclick: e => { if (e.target === d) d.close() } })
    const input = field && h(field.long ? 'textarea' : 'input', { ...(field.long ? { rows: 3 } : { type: field.money ? 'text' : 'text' }), inputMode: field.money ? 'numeric' : 'text', autocomplete: 'off', placeholder: field.hint ?? '', maxLength: field.most ?? 12, value: field.value ?? '', 'aria-label': field.label ?? title })
    const wrong = h('p.wrong', { role: 'alert', hidden: true })
    const pick = o => {
      if (field && o.ok) {
        const v = field.money ? Number(input.value.replace(/[^\d]/g, '')) : input.value.trim()
        if (field.money && (v < (field.least ?? 1) || v > field.top)) { wrong.textContent = v > field.top ? `At most ${usd(field.top)}.` : 'Type an amount.'; wrong.hidden = false; return }
        if (!field.money && !v) { wrong.textContent = 'Write something first.'; wrong.hidden = false; return }
        d.answer = { pick: o.key, value: v }
      } else d.answer = o.key === undefined ? null : { pick: o.key }
      d.close()
    }
    d.append(h('form', { method: 'dialog', onsubmit: e => { e.preventDefault(); pick(options.find(o => o.ok) ?? options[0]) } }, h('h2', {}, title), text.map(t => h('p', {}, t)), input, wrong, h('.acts', {}, options.map(o => button(o.text, () => pick(o), o.cls ?? '')))))
    document.body.append(d); d.showModal(); input?.focus()
  })
}
const sure = async (title, text, yes, cls = '.main') => (await ask({ title, text: [text], options: [{ text: yes, key: 'yes', cls }, { text: 'Cancel' }] }))?.pick === 'yes'
const amount = async (title, most, text = [], yes = 'Continue', least = 1) => (await ask({ title, text, field: { money: true, top: most, least, hint: '$0' }, options: [{ text: yes, key: 'yes', ok: true, cls: '.main' }, { text: 'Cancel' }] }))?.value ?? null

// ---- where one is: #market, #chat-maya, #car-12, #sale-4
const TABS = [['chats', 'Friends'], ['market', 'Market'], ['home', 'Home'], ['garage', 'Garage'], ['bank', 'Bank']]
const at = () => { const [k, ...r] = location.hash.slice(1).split('-'); return [k || 'home', r.join('-')] }
const go = to => { location.hash = to }
const back = () => { const [k] = at(); k === 'friend' && back.from === 'chat-' + at()[1] ? go(back.from) : go({ chat: 'chats', friend: 'chats', sale: 'market', car: 'garage', dmv: 'garage' }[k] ?? 'home') }
const row = ({ left, title, sub, right, tint, dot, click }) => h(click ? 'button.row' : 'div.row', { type: click ? 'button' : undefined, onclick: click }, left, h('span.words', {}, h('b', {}, title), sub ? h('small', {}, sub) : null), h('span.end', {}, right ? h('span' + (tint ? '.' + tint : ''), {}, right) : null, dot ? h('em', {}, String(dot)) : null, click && !right && !dot ? icon('next') : null))
const friendRow = f => row({ left: face(f), title: f.shown, sub: f.last || (f.on ? 'Playing now' : 'Say hello'), right: ago(f.at), dot: f.fresh, click: () => go('chat-' + f.name) })
const card = () => h('section.card', {}, h('b', {}, 'In your bank'), icon('link'), h('strong', {}, usd(S.me.money)), S.me.save && h('small', {}, `Story: ${S.me.save.name}`))
const segments = (list, is, pick) => h('.seg', { role: 'group' }, list.map(([key, text, k]) => h('button', { type: 'button', 'aria-pressed': String(key === is), onclick: () => pick(key) }, k && icon(k), text)))
const actions = list => h('.quick', {}, list.map(([text, k, click]) => h('button', { type: 'button', onclick: click }, h('span', {}, icon(k)), text)))
const toFriend = async how => {
  if (!S.friends.length) return addFriend()
  const r = await ask({ title: 'Choose a friend', options: [...S.friends.map(f => ({ text: f.shown, key: f.name })), { text: 'Cancel', cls: '.plain' }] }), f = r && S.friends.find(f => f.name === r.pick); if (f) ({ ask: askFor, trade }[how] ?? pay)(f)
}
async function askFor(f) { const n = await amount(`Ask ${f.shown} for`, S.limits.send, ['They can say yes or no.'], 'Ask'); if (n && await act('ask', { name: f.name, amount: n }) && talk.name === f.name) loadTalk(f.name) }
const tile = (id, big, small, click, dot, bike) => h('button.car', { type: 'button', onclick: click }, id ? photo(id) : h('span.photo.none', {}, icon(bike ? 'bike' : 'garage')), h('b', {}, big), h('small', {}, small), dot ? h('em', typeof dot === 'number' ? { 'aria-label': `${dot} offers` } : {}, String(dot)) : null)
// The Department of Multiversal Vehicles, as a sign
const places = () => S.cars.filter(c => !c.out).length
const sign = big => { const n = places(), inside = [h('img', { src: '/img/leonidadmv.png', alt: '', width: 600, height: 480 }), h('span', {}, h('strong', {}, 'DMV'), h('b', {}, 'Department of Multiversal Vehicles'), h('progress', { max: S.limits.cars, value: n, 'aria-hidden': 'true' }), h('small', {}, `${n} of ${S.limits.cars} places taken`))]; return big ? h('div.sign.big', {}, inside) : h('button.sign', { type: 'button', onclick: () => go('dmv') }, inside) }
const mine = c => tile(c.photos[0], c.name, c.listing ? `For sale, ${usd(c.listing.price)}` : c.out ? 'In your universe' : 'At the DMV', () => go('car-' + c.id), S.offers.filter(o => c.listing && o.listing === c.listing.id).length, c.bike)
const myCars = () => [[false, 'At the DMV'], [true, 'In your universe']].map(([out, title]) => { const l = S.cars.filter(c => c.out === out); return l.length > 0 && [h('h2', {}, title), h('.cars', {}, l.map(mine))] })
// What the DMV charges, and how many new cars can still go in. The game does both; here it is only told.
const prices = () => {
  const { fees, newCars, newMins } = S.limits, { left, wait } = S.fresh, line = (k, title, sub, n) => row({ left: h('span.dot.yes', {}, icon(k)), title, sub, right: usd(n), tint: 'money' })
  return [h('h2', {}, 'Prices and limits'),
    h('.quota', {}, h('span', {}, h('b', {}, left ? `New cars: ${left} of ${newCars} left` : 'No new cars for now'), h('small', {}, wait ? `All ${newCars} again in ${Math.ceil(wait / 60)} min` : `${newCars} every ${newMins} minutes`)), h('span.pips', { 'aria-hidden': 'true' }, Array.from({ length: newCars }, (_, i) => h('i' + (i < left ? '.on' : ''))))),
    h('.list', {}, line('garage', 'Portal, car', 'Each way', fees.car), line('bike', 'Portal, motorcycle', 'Each way', fees.bike), ['Basic', 'Advanced', 'Military'].map((t, i) => line('tag', `${t} tracker`, 'To take it out, once', fees.tracker[i + 1]))),
    h('p.dim', {}, 'Paid from your bank here. If a car does not get to your universe, the portal is paid back.')]
}
const forSale = l => tile(l.photos[0], usd(l.price), l.car.name + (l.mine ? ', yours' : ''), () => go('sale-' + l.id), isNew(l) ? 'New' : 0, l.car.bike)
const empty = (k, title, text) => h('.empty', {}, h('span', {}, icon(k)), h('h2', {}, title), h('p', {}, text))
async function addFriend() { const r = await ask({ title: 'Add a friend', text: ['Their name on the App Store.'], field: { most: 20 }, options: [{ text: 'Send request', key: 'yes', ok: true, cls: '.main' }, { text: 'Cancel' }] }); if (r) act('add', { name: r.value }) }
async function answerAsk(a) { const r = await ask({ title: a.shown, text: ['Wants to be your friend.'], options: [{ text: 'Accept', key: 'yes', cls: '.main' }, { text: 'Say no', key: 'remove' }, { text: 'Block', key: 'block', cls: '.bad' }] }); if (r) act(r.pick, { name: a.name }) }
async function answerOffer(o) {
  const r = await ask({ title: `${o.shown} offers ${[o.amount && usd(o.amount), o.swap && `their ${o.swap}`].filter(Boolean).join(' and ')}`, text: [`For your ${o.car}. If you accept, it is theirs right away.`], options: [{ text: 'Accept', key: 'take', cls: '.main' }, { text: 'Say no', key: 'refuse' }, { text: 'Later' }] })
  if (r && await act(r.pick, { id: o.id })) market.list = null
}
// ---- a trade with a friend: which car of theirs, which of yours, and who adds money
const spell = t => { const mine = t.me ? t.give : t.want, theirs = t.me ? t.want : t.give, pays = t.me ? t.amount : -t.amount, l = (c, n) => [c && c.name, n > 0 && usd(n)].filter(Boolean).join(' and ') || 'Nothing'; return { get: l(theirs, -pays), give: l(mine, pays) } }
async function trade(f, wanted) {
  const r = await call('cars', { name: f.name }); if (r.error) return tell(r.error)
  const mine = S.cars.filter(c => !c.listing && !c.out); if (!r.cars.length && !mine.length) return tell('Neither of you has a car to trade.')
  const list = l => l.map(c => ({ text: c.name, key: c.id })), money = { text: 'Only money', key: 0 }, cancel = { text: 'Cancel', cls: '.plain' }
  const a = r.cars.some(c => c.id === wanted) ? { pick: wanted } : await ask({ title: `What do you want from ${f.shown}?`, options: [...list(r.cars), ...(mine.length ? [money] : []), cancel] }); if (!a) return
  const b = await ask({ title: 'What do you give?', options: [...list(mine), ...(a.pick ? [money] : []), cancel] }); if (!b) return
  let n = 0
  if (a.pick && b.pick) {
    const c = await ask({ title: 'Does anybody add money?', options: [{ text: 'No, only the cars', key: 'no', cls: '.main' }, { text: 'I add money', key: 'me' }, { text: `${f.shown} adds money`, key: 'them' }, cancel] }); if (!c) return
    if (c.pick !== 'no') { n = await amount(c.pick === 'me' ? 'You add' : `${f.shown} adds`, S.limits.price, [`You have ${usd(S.me.money)}.`]); if (!n) return; if (c.pick === 'them') n = -n }
  } else { n = await amount(a.pick ? 'How much do you pay?' : 'How much do you ask?', S.limits.price, a.pick ? [`You have ${usd(S.me.money)}.`] : ['Leave it at 0 to give it away.'], 'Continue', a.pick ? 1 : 0); if (n === null) return; if (!a.pick) n = -n }
  const s = spell({ me: true, amount: n, want: r.cars.find(c => c.id === a.pick), give: mine.find(c => c.id === b.pick) })
  if (!await sure(`Offer it to ${f.shown}?`, `You get: ${s.get}. You give: ${s.give}.`, 'Send offer')) return
  if (await act('trade', { name: f.name, amount: n, ...(a.pick && { want: a.pick }), ...(b.pick && { give: b.pick }) }) && talk.name === f.name) loadTalk(f.name)
}
async function answerTrade(m, yes) {
  if (yes) { const s = spell(m); if (!await sure('Accept the trade?', `You get: ${s.get}. You give: ${s.give}. It happens right away.`, 'Accept')) return }
  await act('deal', { id: m.id, yes }); if (talk.name) loadTalk(talk.name)
}
const TRADE = { yes: 'Done', no: 'Not accepted', off: 'Taken back' }
function tradeCard(m) {
  const s = spell(m), theirs = m.me ? m.want : m.give, side = (k, v) => h('div', {}, h('dt', {}, k), h('dd', {}, v))
  return [theirs?.photo && photo(theirs.photo, theirs.name), h('strong', {}, 'Trade'), h('dl', {}, side('You get', s.get), side('You give', s.give)),
    m.state !== 'open' ? h('small', {}, TRADE[m.state]) : h('.acts', {}, m.me ? button('Take it back', () => answerTrade(m, false)) : [button('Accept', () => answerTrade(m, true), '.main'), button('Say no', () => answerTrade(m, false))])]
}
async function pay(f) {
  if (S.me.money < 1) return tell('Your bank is empty. Top up in the game.')
  const n = await amount(`Send to ${f.shown}`, Math.min(S.me.money, S.limits.send), [`You have ${usd(S.me.money)}.`]); if (!n) return
  if (await sure(`Send ${usd(n)}?`, `To ${f.shown}. It cannot be taken back.`, 'Send')) { await act('send', { name: f.name, amount: n }); if (talk.name === f.name) loadTalk(f.name) }
}
const PAGES = {
  home() {
    const todo = [...S.asks.map(a => row({ left: face(a), title: a.shown, sub: 'Wants to be your friend', click: () => answerAsk(a) })), ...S.offers.map(o => row({ left: face(o), title: `${o.shown} made an offer`, sub: `For your ${o.car}`, right: usd(o.amount), tint: 'money', click: () => answerOffer(o) })),
      ...S.trades.filter(t => !t.me && t.state === 'open').map(t => row({ left: face(t), title: `${t.shown} offers a trade`, sub: `You get: ${spell(t).get}`, click: () => go('chat-' + t.name) }))]
    const fresh = market.find || market.kind !== 'all' ? [] : (market.list ?? []).filter(l => !l.mine), news = fresh.filter(isNew).length
    if (!market.list) loadMarket()
    return [card(), actions([['Send', 'send', () => toFriend('send')], ['Ask', 'ask', () => toFriend('ask')], ['Trade', 'trade', () => toFriend('trade')], ['Add friend', 'friend', addFriend]]),
      !S.me.save && h('p.note', {}, 'Open Leonida Link in the game and link your story: then you can top up and add cars.'), told(),
      todo.length > 0 && [h('h2', {}, 'For you'), h('.list', {}, todo)],
      fresh.length > 0 && [h('h2', {}, news ? `${news} new on the market` : 'On the market'), h('.cars', {}, fresh.slice(0, 4).map(forSale)), fresh.length > 4 && button('See all', () => go('market'))],
      push(), h('h2', {}, 'Friends'), S.friends.length ? h('.people', {}, S.friends.map(f => h('button', { type: 'button', onclick: () => go('chat-' + f.name) }, face(f), f.fresh ? h('em', { 'aria-label': `${f.fresh} new` }, String(f.fresh)) : null, h('span', {}, f.shown)))) : h('p.dim', {}, 'Add the people you play with to talk, send money and show them your cars.'),
      h('.list', {}, row({ left: h('span.dot', {}, icon('dmv')), title: 'The DMV', sub: `${places()} of ${S.limits.cars} places taken`, click: () => go('dmv') }))]
  },
  chats() {
    return [S.asks.length > 0 && [h('h2', {}, 'Requests'), h('.list', {}, S.asks.map(a => row({ left: face(a), title: a.shown, sub: 'Wants to be your friend', click: () => answerAsk(a) })))],
      S.friends.length ? [h('h2', {}, 'Chats'), h('.list', {}, S.friends.map(friendRow))] : empty('friends', 'Nobody here yet', 'Your friends need an App Store account too. Add them by their name there.'),
      S.friends.length ? actions([['Add friend', 'friend', addFriend], ['Send', 'send', () => toFriend('send')], ['Ask', 'ask', () => toFriend('ask')], ['Trade', 'trade', () => toFriend('trade')]]) : button('Add a friend', addFriend, '.main'),
      S.asked.length > 0 && [h('h2', {}, 'Waiting for their answer'), h('.list', {}, S.asked.map(a => row({ left: face(a), title: a.shown, click: async () => { if (await sure(a.shown, 'Has not answered yet.', 'Take it back')) act('remove', { name: a.name }) } })))],
      S.blocked.length > 0 && [h('h2', {}, 'Blocked'), h('.list', {}, S.blocked.map(a => row({ left: face(a), title: a.shown, click: async () => { if (await sure(a.shown, 'Is blocked.', 'Unblock')) act('remove', { name: a.name }) } })))]]
  },
  friend(name) {
    const f = S.friends.find(f => f.name === name), x = theirs[name]; if (!f) return h('p.dim', {}, 'You are not friends any more.')
    if (!x || Date.now() - x.at > 20000 && !x.on) look_at(name)
    return [h('.who', {}, face(f, true), h('h1', {}, f.shown), h('p' + (f.on ? '.now' : ''), {}, f.on ? 'Playing now' : '@' + f.name)),
      actions([['Chat', 'chats', () => go('chat-' + name)], ['Send', 'send', () => pay(f)], ['Ask', 'ask', () => askFor(f)], ['Trade', 'trade', () => trade(f)]]),
      !x?.cars ? h('p.dim', {}, 'Looking at their garage…') : [x.sale.length > 0 && [h('h2', {}, 'For sale'), h('.cars', {}, x.sale.map(l => tile(l.photos[0], usd(l.price), l.car.name, () => { if (!market.list?.some(m => m.id === l.id)) (market.list ??= []).push(l); go('sale-' + l.id) }, 0, l.car.bike)))],
        x.cars.length > 0 && [h('h2', {}, 'At the DMV'), h('.cars', {}, x.cars.map(c => tile(c.photos[0], c.name, 'Offer a trade', () => trade(f, c.id), 0, c.bike)))], !x.sale.length && !x.cars.length && h('p.dim', {}, `${f.shown} has nothing at the DMV now.`)],
      h('h2', {}, 'Friendship'), button('Remove friend', () => leave(f, 'remove')), button('Block', () => leave(f, 'block'), '.bad')]
  },
  dmv() {
    const step = (n, title, text) => h('li', {}, h('i', {}, String(n)), h('div', {}, h('b', {}, title), h('p', {}, text))), kind = (k, title, sub, yes) => row({ left: h('span.dot' + (yes ? '.yes' : ''), {}, icon(k)), title, sub })
    return [sign(true), h('p.only', {}, 'Cars and motorcycles only'),
      h('h2', {}, 'How it works'), h('ol.steps', {}, step(1, 'Put it in', 'In the game: sit in it or stand next to it. An agent comes out of a portal and drives it away. It leaves your game.'), step(2, 'Sell it or trade it', 'On the market to anybody, or with a friend in the chat. It needs photos you took.'), step(3, 'Bring it out', 'A portal opens on the road near you. Register it there before you sell it in the game.')),
      prices(), h('h2', {}, 'What goes in'), h('.list', {}, kind('garage', 'Cars', 'Pickups and vans too', true), kind('bike', 'Motorcycles', 'Any with an engine and two wheels', true), kind('no', 'Nothing else', 'No bicycles, boats, planes, trucks or quads')),
      h('h2', {}, 'Is it registered to you?'), h('p.note', {}, 'Then sell it in the game first. Your game makes a registered car again when it is gone, so there would be two; sold, it is off its list. You do not lose it: before the sale the app saves its paint, its parts and your photos, and what the buyer paid is yours too. A stolen or unregistered car goes in right away.'), myCars()]
  },
  market() {
    if (!market.list) { loadMarket(); return h('p.dim', {}, 'Looking…') }
    return [market.list.length ? h('.cars', {}, market.list.map(forSale))
      : market.find ? empty('search', 'Nothing found', 'Nothing like that is for sale.') : market.kind === 'bikes' ? empty('bike', 'No motorcycles for sale', 'Yours could be the first: sell it from the game.') : empty('market', 'No cars for sale', 'Yours could be the first: sell it from the game.'), market.more && button('More', () => loadMarket(true))]
  },
  garage() {
    return [sign(), S.cars.length ? myCars() : empty('garage', 'No cars yet', 'Put in one of yours from the game, a car or a motorcycle, or buy one on the market.'),
      S.sent.length > 0 && [h('h2', {}, 'Your offers'), h('.list', {}, S.sent.map(o => row({ left: h('span.dot', {}, icon('tag')), title: o.car, sub: ({ open: 'Waiting', yes: 'Accepted', no: 'Not accepted', off: 'Taken back' })[o.status] + (o.swap ? `, with your ${o.swap}` : ''), right: usd(o.amount), click: o.status === 'open' ? async () => { if (await sure('Your offer', `${usd(o.amount)} for the ${o.car}.`, 'Take it back')) act('refuse', { id: o.id }) } : null })))]]
  },
  bank() {
    const list = S.money.filter(m => flow === 'all' || (flow === 'in') === (m.amount > 0)), key = d => new Date(d).toDateString(), days = [...new Set(list.map(m => key(m.at)))]
    const called = d => d === key(Date.now()) ? 'Today' : d === key(Date.now() - 864e5) ? 'Yesterday' : day(d)
    return [card(), actions([['Send', 'send', () => toFriend('send')], ['Ask', 'ask', () => toFriend('ask')]]), h('p.note', {}, 'Top up and take out in the game: with BuckMe or with your cash there.'), week(),
      h('h2', {}, 'Activity'), S.money.length ? segments([['all', 'All'], ['in', 'In', 'into'], ['out', 'Out', 'out']], flow, k => { flow = k; draw() }) : h('p.dim', {}, 'Nothing yet.'),
      S.money.length > 0 && !list.length && h('p.dim', {}, 'Nothing here.'),
      days.map(d => [h('h3', {}, called(d)), h('.list', {}, list.filter(m => key(m.at) === d).map(m => row({ left: h('span.dot', {}, icon(m.amount > 0 ? 'into' : 'out')), title: m.what, sub: m.note, right: (m.amount > 0 ? '+' : '') + usd(m.amount), tint: m.amount > 0 ? 'money.up' : 'money' })))])]
  },
  car(id) {
    const c = S.cars.find(c => c.id === Number(id)), l = c?.listing
    if (!c) return h('p.dim', {}, 'That car is not yours any more.')
    return [c.photos.length > 0 && shots(c.photos, c.name), h('.name', {}, h('h1', {}, c.name), l && h('strong.money', {}, usd(l.price))), l?.note && h('p', {}, l.note),
      l && h('.list', {}, S.offers.filter(o => o.listing === l.id).map(o => row({ left: face(o), title: o.shown, sub: o.swap ? `And their ${o.swap}` : 'Offer', right: usd(o.amount), tint: 'money', click: () => answerOffer(o) }))),
      l ? [button('Change the price', async () => { const n = await amount('New price', S.limits.price, [`Now ${usd(l.price)}.`], 'Save'); if (n) act('price', { id: l.id, price: n }) }), button('Take it off the market', async () => { if (await sure('Take it off the market?', 'Open offers for it end too.', 'Take it off')) act('unsell', { id: l.id }) })]
        : c.out ? h('p.dim', {}, 'It is in your universe. Put it back, in the game, to sell or trade it. If you lost it there, bring it again.')
        : c.shots.length ? button('Sell it', async () => { const n = await amount('Price', S.limits.price, [`${c.name}, with the photos you took of it.`], 'Put it up for sale'); if (n && await act('sell', { car: c.id, price: n, note: '', photos: c.shots })) market.list = null }, '.main')
        : h('p.dim', {}, 'It waits at the DMV. In the game you can bring it to your universe, or trade it from here. To sell it, it needs photos you took.'), facts(c),
      !l && button(c.out ? 'Take off this list' : 'Scrap it', async () => { if (await (c.out ? sure('Take it off this list?', `The ${c.name} stays in your game.`, 'Take off') : sure('Scrap it?', `The ${c.name} is at the DMV and in no game. Scrapped, it is gone for good.`, 'Scrap it', '.bad')) && await act('scrap', { car: c.id })) go('garage') }, '.plain')]
  },
  sale(id) {
    const l = market.list?.find(l => l.id === Number(id))
    if (!l) { loadOne(Number(id)); return h('p.dim', {}, sale.gone === id ? 'That car is not for sale any more.' : 'One moment…') }
    return [shots(l.photos, l.car.name), h('.name', {}, h('h1', {}, l.car.name), h('strong.money', {}, usd(l.price))), h('p.dim', {}, l.mine ? 'Yours' : `by ${l.by.shown}`), l.note && h('p', {}, l.note),
      l.mine ? button('Open in Garage', () => go('garage')) : [button(`Buy for ${usd(l.price)}`, async () => {
        if (S.me.money < l.price) return tell(`You have ${usd(S.me.money)}. Top up in the game.`)
        if (await sure('Buy it?', `${l.car.name} for ${usd(l.price)}. It waits for you at the DMV.`, 'Buy') && await act('buy', { id: l.id, price: l.price })) { market.list = null; go('garage') } else market.list = null
      }, '.main'), button('Make an offer', () => offer(l))], facts(l.car), !l.mine && button('Report', async () => { if (await sure('Report this car?', 'Someone who runs the site looks at its photos and words.', 'Report')) act('report', { listing: l.id }) }, '.plain')]
  },
}
// What came in and went out in the last seven days
function week() {
  const w = S.week ?? [], up = w.reduce((n, d) => n + d.up, 0), down = w.reduce((n, d) => n + d.down, 0); if (!up && !down) return null
  const top = Math.max(...w.map(d => Math.max(d.up, d.down))), bar = (n, cls) => h('i' + cls, { ariaHidden: 'true' })
  const cols = w.map((d, i) => { const l = [bar(d.up, '.up'), bar(d.down, '.down')]; [d.up, d.down].forEach((n, k) => { l[k].style.height = n ? Math.max(8, 100 * n / top) + '%' : '3px'; if (!n) l[k].className = 'none' }); return h('li', { 'aria-label': `In ${usd(d.up)}, out ${usd(d.down)}` }, h('div', {}, l), h('small', {}, i ? new Date(Date.now() - i * 864e5).toLocaleDateString('en-US', { weekday: 'short' }) : 'Today')) }).reverse()
  return h('section.week', {}, h('header', {}, h('b', {}, 'Last 7 days'), h('span.up', {}, 'In ' + usd(up)), h('span.down', {}, 'Out ' + usd(down))), h('ul', {}, cols))
}
async function look_at(name) { const was = theirs[name]; theirs[name] = { ...was, on: true, at: Date.now() }; const r = await call('cars', { name }); theirs[name] = r.error ? { ...was, cars: was?.cars ?? [], sale: was?.sale ?? [], at: Date.now() } : { cars: r.cars, sale: r.sale, at: Date.now() }; if (at()[0] === 'friend' && at()[1] === name) draw() }
async function leave(f, how) { if (await sure(how === 'block' ? `Block ${f.shown}?` : `Remove ${f.shown}?`, how === 'block' ? 'They cannot write to you or ask you again.' : 'You can add each other again.', how === 'block' ? 'Block' : 'Remove', '.bad') && await act(how, { name: f.name })) go('chats') }
const sale = { gone: null, asked: null }
async function loadOne(id) {
  if (sale.asked === id) return
  sale.asked = id; const r = await call('one', { id }); sale.asked = null
  if (r.listing) (market.list ??= []).push(r.listing); else sale.gone = String(id)
  if (r.listing || at()[0] === 'sale') { if (!r.listing) root.replaceChildren(h('p.dim', {}, 'That car is not for sale any more.')); else draw() }
}
async function offer(l) {
  const free = S.cars.filter(c => !c.listing && !c.out), r = await ask({ title: 'What do you offer?', text: [`${l.car.name}, ${usd(l.price)}.`], options: [{ text: 'Money', key: 0, cls: '.main' }, ...free.map(c => ({ text: `My ${c.name}`, key: c.id })), { text: 'Cancel' }] }); if (!r) return
  const n = await amount(r.pick ? 'Money on top' : 'Your offer', S.limits.price, [`You have ${usd(S.me.money)}.`, ...(r.pick ? ['Leave it at 0 to offer only the car.'] : [])], 'Send offer', r.pick ? 0 : 1)
  if (n !== null) act('offer', { id: l.id, amount: n, ...(r.pick && { car: r.pick }) })
}
const shots = (l, name) => h('.shots', { tabIndex: 0, role: 'group', 'aria-label': `Photos of the ${name}` }, l.map((p, i) => photo(p, `${name}, photo ${i + 1}`)))
const facts = c => h('dl.facts', {}, [['Engine', Math.round(c.engine * 100) + '%'], ['Body', Math.round(c.body * 100) + '%'], ['Owners', c.hands]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, String(v)))))

// ---- a conversation
async function loadTalk(name) {
  const r = await call('thread', { name }); if (at()[1] !== name) return
  if (r.error) { tell(r.error); return go('chats') }
  const last = talk.name === name ? talk.list.at(-1)?.id : 0; talk = { name, list: r.messages, old: talk.name === name ? talk.old.filter(m => m.id < (r.messages[0]?.id ?? 0)) : [], more: talk.name === name && talk.old.length ? talk.more : r.messages.length === 40 }
  drawTalk(last !== r.messages.at(-1)?.id); const f = S.friends.find(f => f.name === name); if (f) { f.fresh = 0; tabs() }
}
function drawTalk(down) {
  const box = document.getElementById('talk'); if (!box) return
  const stays = !down && box.scrollTop + box.clientHeight < box.scrollHeight - 40, was = box.scrollTop
  const all = [...talk.old, ...talk.list]
  box.replaceChildren(...(talk.more ? [button('Older messages', older, '.plain')] : []), ...(all.length ? all.map(m => {
    const inside = m.kind === 'photo' ? photo(m.photo, 'Photo') : m.kind === 'text' ? h('p', {}, m.body) : m.kind === 'trade' ? tradeCard(m) : [h('strong', {}, usd(m.amount)), h('small', {}, m.kind === 'money' ? (m.me ? 'Sent' : 'For you') + (m.body ? `: ${m.body}` : '') : m.state === 'paid' ? 'Paid' : m.state === 'no' ? 'Not paid' : m.me ? 'You asked for it' : 'Asks you for it'),
      m.kind === 'ask' && m.state === 'open' && !m.me && h('.acts', {}, button('Send', async () => { await act('answer', { id: m.id, yes: true }); loadTalk(talk.name) }, '.main'), button('Say no', async () => { await act('answer', { id: m.id, yes: false }); loadTalk(talk.name) }))]
    return h(`div.m.${m.kind}${m.me ? '.me' : ''}`, {}, inside, h('time', {}, ago(m.at)), !m.me && (m.kind === 'text' || m.kind === 'photo') && h('button.flag', { type: 'button', 'aria-label': 'Report this message', onclick: async () => { if (await sure('Report this message?', 'Someone who runs the site looks at it.', 'Report')) act('report', { message: m.id }) } }, icon('more')))
  }) : [h('p.dim', {}, 'Say hello.')]))
  box.scrollTop = stays ? was : box.scrollHeight
}
async function older() {
  const name = talk.name, box = document.getElementById('talk'), r = await call('thread', { name, before: (talk.old[0] ?? talk.list[0]).id }); if (r.error) return tell(r.error); if (talk.name !== name) return
  talk.old = [...r.messages, ...talk.old]; talk.more = r.messages.length === 40; const left = box.scrollHeight - box.scrollTop; drawTalk(); box.scrollTop = box.scrollHeight - left
}
function chat(name) {
  const f = S.friends.find(f => f.name === name); if (!f) return h('p.dim', {}, 'You are not friends any more.')
  const input = h('textarea', { rows: 1, maxLength: 500, placeholder: 'Message', 'aria-label': `Message to ${f.shown}`, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); send() } } })
  const send = async () => { const body = input.value.trim(); if (!body) return; input.value = ''; const r = await call('say', { name, body }); if (r.error) { tell(r.error); input.value = body } else loadTalk(name) }
  const album = async () => {
    if (!S.album.length) return tell('Take photos with the phone in the game: they show up here.')
    const d = h('dialog', { 'aria-label': 'Your photos', onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close() } }, h('form', {}, h('h2', {}, 'Your photos'), h('.album', {}, S.album.map(p => h('button', { type: 'button', 'aria-label': 'Send this photo', onclick: async () => { d.close(); const r = await call('say', { name, photo: p.id }); r.error ? tell(r.error) : loadTalk(name) } }, photo(p.id)))), h('.acts', {}, button('Cancel', () => d.close())))); document.body.append(d); d.showModal()
  }
  const money = async () => {
    const r = await ask({ title: f.shown, options: [{ text: 'Send money', key: 'send', cls: '.main' }, { text: 'Ask for money', key: 'ask' }, { text: 'Offer a trade', key: 'trade' }, { text: `About ${f.shown}`, key: 'friend' }, { text: 'Cancel' }] }); if (!r) return
    if (r.pick === 'send') return pay(f)
    if (r.pick === 'ask') return askFor(f)
    if (r.pick === 'trade') return trade(f)
    back.from = 'chat-' + name; go('friend-' + name)
  }
  setTimeout(() => talk.name === name && drawTalk(true)); loadTalk(name)
  return [h('div', { id: 'talk', 'aria-live': 'polite' }, h('p.dim', {}, 'One moment…')), h('form.say', { onsubmit: e => { e.preventDefault(); send() } }, h('button.round', { type: 'button', 'aria-label': 'Send a photo', onclick: album }, icon('photo')), h('button.round', { type: 'button', 'aria-label': 'Money, trades and more', onclick: money }, icon('ask')), input, h('button.round.main', { 'aria-label': 'Send' }, icon('send')))]
}
async function loadMarket(more) {
  if (more && loadMarket.on) return; const turn = ++market.turn; loadMarket.on = true
  const r = await call('market', { find: market.find, kind: market.kind, ...(more && market.list?.length && { before: market.list.at(-1).id }) })
  if (turn !== market.turn) return // they typed or chose faster than the answer came
  loadMarket.on = false
  if (r.error) { market.list ??= []; tell(r.error) } else { market.list = more ? [...market.list, ...r.listings] : r.listings; market.more = r.more; if (!more && !market.find && market.kind === 'all' && r.listings[0]) store.set('ll-seen', Math.max(Number(store.get('ll-seen')) || 0, r.listings[0].id)) }
  if (at()[0] === 'market' || at()[0] === 'home' && market.list.length) draw()
}

// What whoever runs the store has to tell everyone, until it is put away here
function told() {
  const n = S.news?.find(n => n.id > (Number(store.get('ll-news')) || 0)); if (!n) return null
  const read = () => { const d = h('dialog', { 'aria-label': n.title, onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close() } }, h('form', { method: 'dialog' }, h('h2', {}, n.title), h('p.long', {}, n.info || n.body), h('.acts', {}, (n.links ?? []).map(l => h('a.b', { href: l.url, target: '_blank', rel: 'noopener' }, l.label)), button('Close', () => d.close())))); document.body.append(d); d.showModal() }
  return h('.note.told', {}, n.cover && h('img', { src: '/' + n.cover, alt: '', width: 880, height: 496 }), h('b', {}, n.title), h('p', {}, n.body), h('.acts', {}, (n.info || n.links) && button('Read more', read, '.main'), button('Got it', () => { store.set('ll-news', n.id); draw() })))
}
// ---- notifications
const key = Uint8Array.from(atob((document.body.dataset.key ?? '').replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const ua = navigator.userAgent, apple = /iPhone|iPad|iPod/.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1, android = /Android/.test(ua), installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
const worker = 'serviceWorker' in navigator ? navigator.serviceWorker.register('/sw.js').catch(() => null) : Promise.resolve(null)
const canPush = () => !S.me.push && store.get('ll-push') !== 'no' && key.length > 0 && 'PushManager' in window
async function turnOn() {
  try {
    if (await Notification.requestPermission() !== 'granted') return tell('They are blocked for this app on your phone.')
    const reg = await worker; await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription()
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); return await act('push', sub.toJSON())
  } catch { tell('It did not work in this browser.') }
}
const push = () => !canPush() ? null : h('.note', {}, h('p', {}, 'Know when a friend writes or somebody wants your car.'), h('.acts', {}, button('Turn on notifications', turnOn, '.main'), button('Not now', () => { store.set('ll-push', 'no'); draw() })))

// ---- the first time: on the home screen, signed in, and told when something happens
const given = (c => /^[A-Z0-9]{8}$/.test(c ?? '') ? c : '')(new URLSearchParams(location.search).get('code')) // from the picture in the game
if (new URLSearchParams(location.search).get('app')) store.set('ll-app', '1') // it has an icon of its own; the store's one can show this page too
if (location.search) history.replaceState(null, '', location.pathname + location.hash)
const spelled = c => c.slice(0, 4) + '-' + c.slice(4)
function page(name, ...kids) { // nothing of the app around it
  document.querySelectorAll('dialog').forEach(d => d.close()); document.body.dataset.page = name; document.title = 'Leonida Link'; top_.replaceChildren(); bar.replaceChildren(); root.replaceChildren(...kids.flat(9).filter(Boolean)); scrollTo(0, 0)
}
const hello = (n, title, text) => h('.hello', {}, h('img', { src: '/img/leonida192.png', alt: '', width: 96, height: 96 }), n > 0 && h('p.at', {}, `Step ${n} of 3`), h('h1', {}, title), text && h('p', {}, text))
const steps = l => h('ol.steps', {}, l.map(([k, title, text]) => h('li', {}, h('i', {}, icon(k)), h('div', {}, h('b', {}, title), text && h('p', {}, text)))))
const codeCard = () => given && h('.note.code', {}, h('p', {}, 'If it asks for a code there, it is the one your game shows:'), h('strong', {}, spelled(given)), button('Copy the code', async e => { try { await navigator.clipboard.writeText(spelled(given)); e.target.textContent = 'Copied' } catch { tell('It could not be copied.') } }))
function setup() {
  if (installed() && store.get('ll-app') !== '1') { // inside the icon of App Store VI: there is no Share there
    const link = location.origin + '/leonida'
    return page('setup', hello(1, 'Open it in ' + (apple ? 'Safari' : 'your browser'), 'You are inside the App Store VI icon, and Leonida Link gets one of its own from there.'), steps([['link', 'Copy the link', 'With the button below.'], ['search', 'Open ' + (apple ? 'Safari' : 'your browser'), 'From your home screen, and paste it.'], ['plus', 'Add it to your home screen', 'It shows you how.']]),
      button('Copy the link', async e => { try { await navigator.clipboard.writeText(link); e.target.textContent = 'Copied' } catch { tell(link) } }, '.main'), button('Use it here', () => { store.set('ll-setup', 'done'); start() }, '.plain'))
  }
  const stay = button('Use it in the browser', () => { store.set('ll-setup', 'done'); start() }, '.plain'), open = ['phone', 'Open Leonida Link', 'From your home screen. You sign in there.']
  const how = apple ? [['share', 'Press Share', /CriOS|FxiOS|EdgiOS/.test(ua) ? 'The square with an arrow, next to the address.' : 'The square with an arrow. Not there? Press the three dots first.'], ['plus', 'Choose Add to Home Screen', 'Scroll down to find it, or press View More.'], ['check', 'Press Add', 'If it shows Open as Web App, leave it on.'], open]
    : [['menu', 'Open the menu of your browser', /SamsungBrowser/.test(ua) ? 'The three lines at the bottom.' : 'The three dots.'], ['plus', /SamsungBrowser/.test(ua) ? 'Choose Add page to, Home screen' : 'Choose Add to Home screen', 'It may say Install app.'], ['check', 'Say yes', ''], open]
  const main = !apple && window.offered && button('Add to home screen', async () => { const o = window.offered; window.offered = null; o.prompt(); if ((await o.userChoice).outcome !== 'accepted') setup() }, '.main')
  page('setup', hello(1, 'Put it on your home screen', 'It opens like an app, with the newest cars for sale each time, and it can tell you when a friend writes.'), main || steps(how), main && h('.list', {}, row({ left: h('span.dot', {}, icon('phone')), title: 'One press', sub: 'Your phone asks you first' })), codeCard(), stay)
}
addEventListener('offered', () => { if (document.body.dataset.page === 'setup') setup() })
addEventListener('appinstalled', () => { store.set('ll-setup', 'done'); if (document.body.dataset.page === 'setup') page('setup', hello(0, 'It is on your home screen', 'Open Leonida Link from there. It can take a few seconds to show up.'), steps([['phone', 'Open Leonida Link', 'You sign in there.']]), codeCard(), button('Stay in the browser', start, '.plain')) })
// With the code that the game shows, or with a password
function signIn(said = '') {
  const code = store.get('ll-code') === given ? '' : given, wrong = h('p.wrong', { role: 'alert', hidden: !said }, said), input = h('input', { name: 'code', value: code && spelled(code), placeholder: 'ABCD-2345', maxLength: 12, required: true, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, 'aria-label': 'Code from the game' })
  const name = h('input', { name: 'name', placeholder: 'Your new name', maxLength: 20, autocomplete: 'username', autocapitalize: 'none', spellcheck: false, 'aria-label': 'Choose a name', hidden: true }), ask = async (what, data) => { try { return await (await fetch('/api/' + what, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })).json() } catch { return { error: 'No connection. Try again.' } } }
  const b = h('button.b.main', {}, 'Go on'), hint = h('p.dim', {}, code ? 'This is the code your game shows.' : 'In the game: open Leonida Link, press Y, then Add it to your phone.')
  const f = h('form.enter', { onsubmit: async e => {
    e.preventDefault(); wrong.hidden = true; b.disabled = true; const r = await ask('link', { code: input.value, name: name.hidden ? '' : name.value }); b.disabled = false
    const no = t => { wrong.textContent = t; wrong.hidden = false }
    if (r.error) { store.set('ll-code', given); return no(r.error) }
    if (r.ask) { if (r.wrong) no(r.wrong); name.hidden = false; name.required = true; hint.textContent = 'A new account: choose a name of 3 to 20 letters, digits or _.'; return name.focus() }
    store.set('ll-code', given); page('sign', hello(0, 'Now press Yes in the game', 'Leonida Link asks there if it is you.'), h('.waiting', { role: 'status', 'aria-label': 'Waiting' }))
    for (let bad = 0;;) {
      await new Promise(r => setTimeout(r, 2500)); const s = await ask('linked', { key: r.key })
      if (s.wait || s.error?.startsWith('No connection') && ++bad < 20) continue
      if (s.error) return signIn(s.error)
      return s.code ? page('sign', hello(0, 'Your recovery code', 'Take a picture of it. It is the only way back in if you lose your game and your password, and it is not shown again.'), h('.note.code.long', {}, h('strong', {}, s.code)), button('I have it', start, '.main')) : start()
    }
  } }, input, name, wrong, b)
  page('sign', hello(installed() ? 2 : 0, 'Sign in', 'With the code that your game shows. No password.'), f, hint, h('a.b', { href: '/login?next=/leonida' }, 'Use my password'), h('p.dim.small', {}, 'Only type a code that is on your own phone in the game.'))
}
function bell() {
  const on = () => { store.set('ll-bell', 'asked'); start() }
  page('setup', hello(3, 'Know when something happens', 'A friend writes, somebody wants your car, or money comes in.'), h('.list', {}, row({ left: h('span.dot.yes', {}, icon('bell')), title: 'Only what is for you', sub: 'You can turn it off at any time' })), button('Turn on notifications', async () => { await turnOn(); on() }, '.main'), button('Not now', () => { store.set('ll-push', 'no'); on() }, '.plain'))
}
async function start() {
  if ((apple || android) && !(installed() && store.get('ll-app') === '1') && store.get('ll-setup') !== 'done') return setup()
  delete document.body.dataset.page; await load()
}
// ---- the frame
function tabs() {
  const k = at()[0], on = { chat: 'chats', friend: 'chats', sale: 'market', car: 'garage', dmv: 'garage' }[k] ?? k, fresh = { chats: S.friends.reduce((n, f) => n + f.fresh, 0) + S.asks.length, home: S.asks.length + S.offers.length + S.trades.filter(t => !t.me && t.state === 'open').length }
  bar.replaceChildren(...TABS.map(([id, t]) => h('a', { href: '#' + id, 'aria-current': id === on ? 'page' : undefined, className: id === 'home' ? 'mid' : '' }, h('span', {}, icon(id === 'chats' ? 'friends' : id)), h('b', {}, t), fresh[id] ? h('em', { 'aria-label': `${fresh[id]} new` }, String(Math.min(99, fresh[id]))) : null)))
}
function draw() {
  if (!S || ['setup', 'sign'].includes(document.body.dataset.page)) return
  const [k, id] = at(), f = k === 'chat' && S.friends.find(f => f.name === id), deep = ['chat', 'friend', 'sale', 'car', 'dmv'].includes(k)
  document.body.dataset.page = k
  const title = f ? f.shown : k === 'chat' ? 'Chat' : { sale: 'For sale', car: 'Your car', friend: 'Friend', dmv: 'The DMV' }[k] ?? TABS.find(t => t[0] === k)?.[1] ?? 'Home', shown = title === 'Home' ? 'Leonida Link' : title
  document.title = `${title} · Leonida Link`
  top_.replaceChildren(...[deep && h('button.round', { type: 'button', 'aria-label': 'Back', onclick: back }, icon('back')), f && h('button.me', { type: 'button', 'aria-label': `About ${f.shown}`, onclick: () => { back.from = 'chat-' + f.name; go('friend-' + f.name) } }, face(f)), h(deep && k !== 'chat' ? 'p' : 'h1', {}, shown, f?.on ? h('small', {}, 'Playing now') : null), !deep && h('button.me', { type: 'button', 'aria-label': 'You', onclick: you }, face(S.me))].filter(Boolean))
  tabs()
  if (k === 'market') {
    let find = document.getElementById('find')
    if (!find) { find = h('input', { id: 'find', type: 'search', placeholder: 'Search cars and motorcycles', 'aria-label': 'Search cars and motorcycles', value: market.find, oninput: () => { clearTimeout(find.t); find.t = setTimeout(() => { market.find = find.value.trim(); loadMarket() }, 350) } }); root.replaceChildren(find, h('div', { id: 'kinds' }), h('div', { id: 'found' })) }
    document.getElementById('kinds').replaceChildren(segments([['all', 'All'], ['cars', 'Cars', 'garage'], ['bikes', 'Motorcycles', 'bike']], market.kind, k => { if (k !== market.kind) { market.kind = k; market.list = null; draw(); document.querySelector('#kinds [aria-pressed=true]')?.focus() } }))
    document.getElementById('found').replaceChildren(...[PAGES.market()].flat(9).filter(Boolean)); return
  }
  root.replaceChildren(...[k === 'chat' ? chat(id) : (Object.hasOwn(PAGES, k) ? PAGES[k] : PAGES.home)(id)].flat(9).filter(Boolean))
}
async function you() {
  const s = S.me.save, r = await ask({ title: S.me.shown, text: [s ? `Your story: ${s.name}, linked ${day(s.since)}. You can choose another one in the game from ${day(s.next)} on.` : 'No story is linked yet. Do it in the game.'], options: [S.me.push ? { text: 'Turn off notifications', key: 'off' } : { text: 'Turn on notifications', key: 'on' }, { text: `Theme: ${{ light: 'light', dark: 'dark' }[look()] ?? 'automatic'}`, key: 'look' }, (apple || android) && !(installed() && store.get('ll-app') === '1') && { text: 'Add it to your phone', key: 'phone' }, { text: 'Your account', key: 'account' }, { text: 'Close' }].filter(Boolean) })
  if (r?.pick === 'phone') return setup()
  if (r?.pick === 'look') {
    const is = look() ?? 'auto', t = await ask({ title: 'Theme', options: [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(([key, text]) => ({ key, text, cls: key === is ? '.main' : '' })) })
    if (t) { try { if (t.pick === 'auto') localStorage.removeItem('ll-look'); else localStorage.setItem('ll-look', t.pick) } catch {} paint() }
    return
  }
  if (r?.pick === 'account') location.assign('/account')
  if (r?.pick === 'on') { store.set('ll-push', ''); if (at()[0] === 'home') draw(); else go('home') }
  if (r?.pick === 'off') { const sub = await (await worker)?.pushManager?.getSubscription(); await act('unpush', { endpoint: sub?.endpoint ?? '' }) }
}
let rev = null
async function load() {
  const r = await call('state')
  if (r.error) { if (!S) root.replaceChildren(h('p.dim', {}, r.error), button('Try again', load, '.main')); return }
  S = r; rev = Math.max(rev ?? 0, S.me.rev)
  if (installed() && canPush() && !store.get('ll-bell')) return bell()
  // whoever is writing in a chat keeps what they wrote
  if (at()[0] === 'chat' && document.getElementById('talk')) tabs(); else draw()
}
async function listen() {
  if (document.hidden || !S) return
  try {
    const { n } = await (await fetch('/api/leonida/bell/' + S.me.bell)).json()
    if (n > rev) { rev = n; await load(); if (at()[0] === 'chat') loadTalk(at()[1]) }
  } catch {}
}
addEventListener('hashchange', () => { document.querySelectorAll('dialog').forEach(d => d.close()); draw(); if (at()[0] !== 'chat') scrollTo(0, 0) })
// Opened again: everything as it is now, and this page itself when there is a newer one. What is being written stays
let left = 0
const writing = () => !!document.querySelector('dialog[open]') || [...document.querySelectorAll('textarea, input')].some(i => i.value && i.id !== 'find')
async function again() {
  if (Date.now() - left < 15000 || !S) return listen()
  try { const v = (await (await fetch('/leonida', { cache: 'no-store' })).text()).match(/data-v="([^"]*)"/)?.[1]; if (v && v !== document.body.dataset.v && !writing()) return location.reload() } catch {}
  seen = Number(store.get('ll-seen')) || 0; await load(); if (at()[0] === 'chat') loadTalk(at()[1]); else if (at()[0] === 'home' || at()[0] === 'market') loadMarket()
}
document.addEventListener('visibilitychange', () => { if (document.hidden) left = Date.now(); else again() })
addEventListener('pageshow', e => { if (e.persisted) again() })
setInterval(listen, 4000)
start()
