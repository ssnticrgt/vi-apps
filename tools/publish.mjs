// Run by GitHub Actions: puts approved zips into releases here, exactly as they were approved, and tells the site how
// often each was downloaded. Nothing in a zip is opened or run. What makers wrote never reaches a shell.
import { createHash } from 'node:crypto'
const SITE = process.env.SITE ?? 'https://vi-apps.vercel.app', KEY = process.env.SYNC_KEY, repo = process.env.GITHUB_REPOSITORY
if (!KEY) throw new Error('SYNC_KEY is missing')
const site = async (b, more = '') => { const r = await fetch(SITE + '/api/sync' + more, { method: b ? 'POST' : 'GET', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: b && JSON.stringify(b) }); if (!r.ok) throw new Error(`the site: ${r.status}`); return r.json() }
const git = async (path, method = 'GET', body, host = 'https://api.github.com') => {
  const zip = body instanceof Uint8Array, r = await fetch(host + path, { method, body: zip ? body : body && JSON.stringify(body), headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'vi-apps-robot', ...(zip && { 'content-type': 'application/zip' }) } })
  if (r.status === 404 && method === 'GET') return null
  if (!r.ok) throw new Error(`GitHub: ${method} ${path.split('?')[0]}: ${r.status}`)
  return r.status === 204 ? null : r.json()
}
const { n } = await fetch(SITE + '/api/queue').then(r => r.json())
// Once an hour is enough, so the site's database can sleep. GitHub skips many runs, so it is the first run of an hour, whatever the minute.
const before = await git(`/repos/${repo}/actions/workflows/publish.yml/runs?status=success&per_page=1`).catch(() => null), hour = t => Math.floor(new Date(t) / 36e5)
const hourly = process.env.EVERYTHING === 'true' || !before?.workflow_runs?.[0] || hour(before.workflow_runs[0].run_started_at) !== hour(Date.now())
let bad = 0
if (n || hourly) for (const v of await site()) try {
  const b = new Uint8Array(await fetch(v.url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(`the zip: ${r.status}`))))
  if (b.length !== v.size || createHash('sha256').update(b).digest('hex') !== v.sha256) throw new Error('it is not the zip that was approved')
  const tag = `${v.app}-${v.version.replace(/ /g, '-')}`, name = v.app === 'app_store_vi' ? `AppStoreVI-${v.version}.zip` : `${tag}.zip`
  // one left half done by a run before this
  const rel = await git(`/repos/${repo}/releases/tags/${tag}`) ?? await git(`/repos/${repo}/releases`, 'POST', { tag_name: tag, name: `${v.name} ${v.version}`, body: `sha256 ${v.sha256}`, make_latest: 'false' })
  for (const a of rel.assets ?? []) await git(`/repos/${repo}/releases/assets/${a.id}`, 'DELETE')
  const a = await git(`/repos/${repo}/releases/${rel.id}/assets?name=${encodeURIComponent(name)}`, 'POST', b, 'https://uploads.github.com')
  if (!(await site({ id: v.id, url: a.browser_download_url })).ok) throw new Error('the site did not take it')
  console.log('published', tag)
} catch (e) { bad++; console.error(v.app, e.message) }
if (hourly) for (const a of await site(null, '?repos')) try { // apps whose maker connected a repository: what it has now. The site takes what is new
  const at = `/repos/${a.repo}`, r = await git(at), l = r && await git(`/repos/${r.full_name}/releases?per_page=10`)
  const release = r ? { app: a.app, id: r.id, name: r.full_name, list: l.filter(x => !x.draft && !x.prerelease).map(x => ({ tag: x.tag_name, body: (x.body ?? '').slice(0, 5000), assets: x.assets.slice(0, 60).map(f => ({ id: f.id, name: f.name, size: f.size })) })) } : { app: a.app, gone: true }
  if ((await site({ release })).new) console.log('came in', a.app)
} catch (e) { bad++; console.error(a.app, e.message) }
if (hourly) {
  const counts = {}
  for (let p = 1; p < 50; p++) { const l = await git(`/repos/${repo}/releases?per_page=100&page=${p}`); for (const r of l) for (const a of r.assets) counts[a.name] = a.download_count; if (l.length < 100) break }
  await site({ counts }); console.log(Object.keys(counts).length, 'counted')
  // GitHub turns a schedule off after 60 quiet days
  await git(`/repos/${repo}/actions/workflows/publish.yml/enable`, 'PUT').catch(e => console.error(e.message))
}
if (bad) process.exitCode = 1
