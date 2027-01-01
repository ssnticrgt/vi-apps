// Connecting a Discord account to a VI Apps account, and telling the bot when a verified modder's app goes live.
// Needs DISCORD_CLIENT_ID + DISCORD_CLIENT_SECRET (OAuth) and VI_LINK_KEY (shared with the bot). All optional: without them it is inert.
import { timingSafeEqual } from 'node:crypto'
import { open } from './db.mjs'
const SITE = 'https://vi-apps.vercel.app', BOT = process.env.VI_BOT_URL || 'https://vi-bot-sigma.vercel.app'
export const REDIRECT = SITE + '/discord/callback'
const ID = /^\d{15,21}$/
export const ready = () => !!(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET)

export const authUrl = state => 'https://discord.com/oauth2/authorize?' + new URLSearchParams({
  client_id: process.env.DISCORD_CLIENT_ID || '', response_type: 'code', redirect_uri: REDIRECT, scope: 'identify', state, prompt: 'consent',
})

// trade the code for the Discord account; returns { id, name } or null
export async function exchange(code) {
  try {
    const r = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(8000),
      body: new URLSearchParams({ client_id: process.env.DISCORD_CLIENT_ID, client_secret: process.env.DISCORD_CLIENT_SECRET, grant_type: 'authorization_code', code, redirect_uri: REDIRECT }),
    })
    if (!r.ok) return null
    const tok = await r.json()
    const me = await fetch('https://discord.com/api/users/@me', { headers: { authorization: `${tok.token_type} ${tok.access_token}` }, signal: AbortSignal.timeout(8000) })
    if (!me.ok) return null
    const u = await me.json()
    return ID.test(u.id) ? { id: u.id, name: String(u.global_name || u.username || '').slice(0, 60) } : null
  } catch (e) { console.error('discord exchange', e.message); return null }
}

// save the Discord account on a user; returns 'taken' if another account already has it
export async function connect(userId, discordId, name) {
  const d = await open()
  const [other] = await d.q('select id from users where discord_id = $1 and id <> $2', [discordId, userId])
  if (other) return 'taken'
  await d.q('update users set discord_id = $2, discord_name = $3 where id = $1', [userId, discordId, name])
  return 'ok'
}
export async function disconnect(userId) {
  // letting go of Discord also drops the verified-modder link; the bot keeps the channel until staff remove it
  await (await open()).q("update users set discord_id = null, discord_name = '', verified = false, discord_channel = '', discord_role = '' where id = $1", [userId])
}

// ---- server-to-server, only for the bot (VI_LINK_KEY)
export function fromBot(headerKey) {
  const key = process.env.VI_LINK_KEY
  if (!key) return false
  const a = Buffer.from(String(headerKey ?? '')), b = Buffer.from(key)
  return a.length === b.length && timingSafeEqual(a, b)
}
export async function bot(f) {
  const id = String(f.discord ?? '')
  if (!ID.test(id)) return { error: 'bad id' }
  const d = await open()
  if (f.do === 'linked') {
    const [u] = await d.q('select name, shown, verified, discord_channel, discord_role from users where discord_id = $1', [id])
    return u ? { linked: true, shown: u.shown, name: u.name, verified: u.verified, channel: u.discord_channel, role: u.discord_role } : { linked: false }
  }
  if (f.do === 'verified') {
    const r = await d.q('update users set verified = true, discord_channel = $2, discord_role = $3 where discord_id = $1 returning id', [id, String(f.channel ?? '').slice(0, 21), String(f.role ?? '').slice(0, 21)])
    return { ok: r.length > 0 }
  }
  if (f.do === 'unverified') {
    // the owner removed them in Discord: drop verified + channel + role, but keep the Discord link itself
    const r = await d.q("update users set verified = false, discord_channel = '', discord_role = '' where discord_id = $1 returning id", [id])
    return { ok: r.length > 0 }
  }
  return { error: 'no such thing' }
}

// ---- tell the bot a verified modder's app just went live, so it posts in their channel
async function callBot(path, payload) {
  const key = process.env.VI_LINK_KEY
  if (!key) return
  try {
    const r = await fetch(BOT + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-vi-key': key }, body: JSON.stringify(payload), signal: AbortSignal.timeout(6000) })
    if (!r.ok) console.error('bot', path, r.status)
  } catch (e) { console.error('bot', path, e.message) }
}
export async function onLive(appId, version) {
  const [r] = await (await open()).q("select a.name, u.discord_channel as channel, u.discord_role as role from apps a join users u on u.id = a.owner where a.id = $1 and u.verified and u.discord_channel <> ''", [appId])
  if (!r) return
  const [{ n }] = await (await open()).q("select count(*)::int as n from versions where app = $1 and status = 'live'", [appId])
  await callBot('/api/hook', { do: 'announce', sign: n > 1 ? 'update' : 'new', channel: r.channel, role: r.role, title: `${r.name} ${version}`.slice(0, 200), body: `A new version of ${r.name} is out.`, url: `${SITE}/app/${appId}` })
}
