// Sends a just-published announcement to a Discord channel through a webhook, so the server hears it too.
// Set DISCORD_ANNOUNCE_WEBHOOK to the channel webhook URL. DISCORD_ANNOUNCE_MENTION (optional) is a role id to ping.
// It never throws: if Discord is unset or fails, the announcement still goes out as usual.
const SITE = 'https://vi-apps.vercel.app', BLUE = 0x4aa0ff

export async function announce(v) {
  const url = process.env.DISCORD_ANNOUNCE_WEBHOOK
  if (!url) return
  const mention = (process.env.DISCORD_ANNOUNCE_MENTION || '').trim()
  const links = (v.links || []).map(l => `[${l.label}](${l.url})`).join(' · ')
  const description = [v.body, links].filter(Boolean).join('\n\n').slice(0, 4000)
  const embed = { color: BLUE, title: String(v.title).slice(0, 256), description }
  if (v.cover) embed.image = { url: `${SITE}/${v.cover}` }
  const body = {
    ...(mention ? { content: `<@&${mention}>` } : {}),
    embeds: [embed],
    allowed_mentions: mention ? { parse: [], roles: [mention] } : { parse: [] },
  }
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) })
    if (!r.ok) console.error('discord announce', r.status)
  } catch (e) { console.error('discord announce', e.message) }
}
