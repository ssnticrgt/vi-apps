// The robot, run by GitHub Actions. check: looks at the zip of a submission and answers in the issue.
// approve: when someone who runs this repository puts the label "approved", keeps a copy of exactly the zip that was
// checked in a release, and puts the app in the catalogue. Nothing from a zip is ever run, and nothing a maker wrote
// reaches a shell: the event is read from its file.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { check, newer, RISK, MOST } from './check.mjs'
import { readZip } from './zip.mjs'

const BOT = 'github-actions[bot]', MARK = '<!-- vi-apps '
export const safe = s => '`' + String(s).replace(/[`<>\r\n]/g, ' ').slice(0, 300) + '`'
export const sha = b => createHash('sha256').update(b).digest('hex')
// A zip dropped into the issue, or one in a release of the maker's own.
export function link(body, login) {
  for (const [u] of String(body ?? '').matchAll(/https:\/\/github\.com\/[^\s)"'<>\]]+/g)) {
    if (/^https:\/\/github\.com\/user-attachments\/files\/\d+\/[\w.%-]+\.zip$/i.test(u)) return u
    const m = u.match(/^https:\/\/github\.com\/([\w-]+)\/[\w.-]+\/releases\/download\/[\w.%+-]+\/[\w.%-]+\.zip$/i)
    if (m && m[1].toLowerCase() === login.toLowerCase()) return u
  }
  return null
}
export function known(root = '.') {
  const list = JSON.parse(readFileSync(`${root}/trusted.json`, 'utf8')).github.map(s => s.toLowerCase())
  return login => list.includes(login.toLowerCase())
}
export function entry(id, root = '.') {
  const f = `${root}/apps/${id}/entry.json`
  return existsSync(f) ? { ...JSON.parse(readFileSync(f, 'utf8')), version: JSON.parse(readFileSync(`${root}/apps/${id}/app.json`, 'utf8')).version } : null
}
// What only the catalogue knows: whose app it is and whether it is new.
export function place(r, login, trusted, was) {
  if (!r.app || !r.id) return
  if (was && !trusted && (was.owner ?? '').toLowerCase() !== login.toLowerCase()) r.errors.push(`There is already an app named ${r.id}, by someone else. Give your folder another name.`)
  else if (was && r.app.version && !(newer(r.app.version, was.version)) && was.zip) r.errors.push(`Version ${was.version} is in the store already. Give this one a higher version.`)
  r.ok = !r.errors.length
}
export function answer(r, hash, was) {
  const head = `${MARK}${JSON.stringify({ ok: r.ok, id: r.ok ? r.id : '', sha256: r.ok ? hash : '' })} -->\n`
  const list = (t, v) => v.length ? `\n**${t}**\n${v.slice(0, 40).map(e => `- ${safe(e)}`).join('\n')}\n` : ''
  if (!r.ok) return head + `### Not ready yet\n${list('To fix', r.errors)}${list('Worth a look', r.warnings)}\nFix it, then **edit your first message** and put the new zip in place of the old one. I will look again by myself.`
  const big = [...r.files].sort((a, b) => b.size - a.size)
  return head + `### Ready for review ✅\n${safe(r.app.name)} ${safe(r.app.version)} by ${safe(r.app.developer)}${was ? `, an update of ${safe(was.version)}` : ', a new app'}. A person looks at it next.\n${list('Worth a look', r.warnings)}\n<details><summary>For the reviewer</summary>\n\n- **${r.risk}**: ${RISK[r.risk]}\n- sha256 ${safe(hash)}\n${list('Addresses it mentions', r.hosts)}${list(`${r.files.length} files, largest first`, big.map(f => `${f.name} (${(f.size / 1024).toFixed(1)} KB)`))}\nPut the label \`approved\` to publish exactly this zip.\n</details>`
}
// Puts the app's card in the catalogue.
export async function store(root, r, bytes, info) {
  const files = await readZip(bytes), dir = `${root}/apps/${r.id}`
  rmSync(dir, { recursive: true, force: true })
  const put = async (from, to, app) => {
    mkdirSync(to, { recursive: true })
    writeFileSync(`${to}/app.json`, JSON.stringify(app, null, 2) + '\n')
    for (const p of ['icon.png', ...(app.screenshots ?? [])]) writeFileSync(`${to}/${p}`, await files.get(`${r.id}/${from}${p}`).read())
  }
  // the runner loads an .asi before the game starts: the store has to say so before anyone gets it
  if (r.app.mod && r.files.some(f => /^files\/plugins\/.+\.asi$/i.test(f.name))) r.app.mod.restart = true
  await put('', dir, r.app)
  for (const { id, ...a } of r.parts) await put(`apps/${id}/`, `${dir}/apps/${id}`, a)
  writeFileSync(`${dir}/entry.json`, JSON.stringify({ ...info, risk: r.risk }, null, 2) + '\n')
}

async function fetchZip(url, most) {
  const res = await fetch(url, { headers: { 'user-agent': 'vi-apps-robot' }, signal: AbortSignal.timeout(120000) })
  if (!res.ok) throw new Error(`the zip could not be downloaded (${res.status})`)
  const parts = []; let n = 0
  for await (const c of res.body) { n += c.length; if (n > most) throw new Error(`the zip is larger than ${most >> 20} MB`); parts.push(c) }
  return new Uint8Array(Buffer.concat(parts))
}
async function main(what) {
  const ev = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')), repo = process.env.GITHUB_REPOSITORY, issue = ev.issue
  const api = async (path, method = 'GET', body, host = 'https://api.github.com', type) => {
    const res = await fetch(host + path, { method, body: type ? body : body && JSON.stringify(body), headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'vi-apps-robot', ...(type && { 'content-type': type }) } })
    if (!res.ok) throw new Error(`GitHub: ${method} ${path.split('?')[0]}: ${res.status}`)
    return res.status === 204 ? null : res.json()
  }
  const say = body => api(`/repos/${repo}/issues/${issue.number}/comments`, 'POST', { body })
  const login = issue.user.login, trusted = known()(login), most = trusted ? 400 << 20 : MOST
  const look = async () => {
    const url = link(issue.body, login)
    if (!url) throw new Error('there is no zip in your message. Drop it into the box “Your app”, or give the link to a zip in a release of your own')
    const bytes = await fetchZip(url, most), r = await check(bytes, { trusted }), was = r.id ? entry(/^[a-z0-9_]+$/.test(r.id) ? r.id : '-') : null
    place(r, login, trusted, was)
    return { bytes, r, was, hash: sha(bytes) }
  }
  if (what === 'check') {
    try { const { r, was, hash } = await look(); await say(answer(r, hash, was)) }
    catch (e) { await say(`${MARK}{"ok":false} -->\n### Not ready yet\nI could not look at it: ${safe(e.message)}\n\nEdit your first message to try again.`) }
    return
  }
  const role = (await api(`/repos/${repo}/collaborators/${ev.sender.login}/permission`)).permission
  if (!['admin', 'write'].includes(role)) throw new Error('approved by someone who may not')
  let last = null
  for (let page = 1; ; page++) {
    const c = await api(`/repos/${repo}/issues/${issue.number}/comments?per_page=100&page=${page}`)
    for (const m of c) if (m.user.login === BOT && m.body.startsWith(MARK)) last = JSON.parse(m.body.slice(MARK.length, m.body.indexOf(' -->')))
    if (c.length < 100) break
  }
  try {
    if (!last?.ok) throw new Error('the last check did not pass')
    const { bytes, r, hash } = await look()
    if (!r.ok) throw new Error('it does not pass any more: ' + r.errors[0])
    if (hash !== last.sha256) throw new Error('the zip is not the one that was checked')
    const name = `${r.id}-${r.app.version.replace(/ /g, '-')}.zip`, tag = name.slice(0, -4)
    const rel = await api(`/repos/${repo}/releases`, 'POST', { tag_name: tag, name: `${r.app.name} ${r.app.version}`, body: `sha256 ${hash}`, make_latest: 'false' })
    const file = await api(`/repos/${repo}/releases/${rel.id}/assets?name=${encodeURIComponent(name)}`, 'POST', bytes, 'https://uploads.github.com', 'application/zip')
    await store('.', r, bytes, { owner: entry(r.id)?.owner ?? login, added: new Date().toISOString().slice(0, 10), zip: { url: file.browser_download_url, size: bytes.length, sha256: hash } })
    writeFileSync(process.env.GITHUB_OUTPUT, `id=${r.id}\n`, { flag: 'a' })
  } catch (e) {
    await say(`Not published: ${safe(e.message)}`)
    await api(`/repos/${repo}/issues/${issue.number}/labels/approved`, 'DELETE').catch(() => {})
    throw e
  }
}
async function done() {
  const ev = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')), at = `https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/issues/${ev.issue.number}`
  const headers = { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'vi-apps-robot' }
  await fetch(at + '/comments', { method: 'POST', headers, body: JSON.stringify({ body: 'Published 🎉 It is on the site in a minute or two. For an update, send it again with a higher version.' }) })
  await fetch(at, { method: 'PATCH', headers, body: JSON.stringify({ state: 'closed', state_reason: 'completed' }) })
}
const what = process.argv[1]?.endsWith('robot.mjs') ? process.argv[2] : ''
if (what === 'done') await done()
else if (what) await main(what)
