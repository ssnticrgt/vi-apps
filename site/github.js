// A mod taken from the newest release of its repository: found, shown to be its maker's, and packed here as the store wants it.
import { goodId } from '../tools/check.mjs'
import { writeZip } from '../tools/zip.mjs'
import { repoOf, versionOf, pattern, usable, unpack, roots, gather, guess, packed, wrap, plain } from '../tools/wrap.mjs'
import { post, me } from '/app.js'
const $ = i => document.getElementById(i)
const ask = async path => {
  const r = await fetch('https://api.github.com' + path, { headers: { accept: 'application/vnd.github+json' } }).catch(() => { throw new Error('GitHub cannot be reached. Try again.') })
  if (r.status === 404) return null
  if (r.status === 403 || r.status === 429) throw new Error('GitHub says that is enough for now. Try again in an hour.')
  if (!r.ok) throw new Error(`GitHub answered with ${r.status}. Try again.`)
  return r.json()
}
// { id, name, branch, list }: the repository and its last releases, the newest first. pre: the ones not for everyone too
export async function releases(repo, pre) {
  const r = await ask('/repos/' + repo); if (!r) return null
  const l = await ask(`/repos/${r.full_name}/releases?per_page=10`) ?? []
  return { id: r.id, name: r.full_name, branch: r.default_branch, list: l.filter(x => !x.draft && (pre || !x.prerelease)).map(x => ({ tag: x.tag_name, body: (x.body ?? '').slice(0, 3000), assets: x.assets.slice(0, 60).map(a => ({ id: a.id, name: a.name, size: a.size })) })) }
}
const el = (tag, set = {}, ...inside) => { const n = Object.assign(document.createElement(tag), set); n.append(...inside); return n }
const field = (label, input, hint) => el('label', { className: 'field' }, el('span', { textContent: label }), input, ...(hint ? [el('small', { textContent: hint })] : []))
const select = (name, l) => el('select', { name }, ...l.map(([v, t]) => el('option', { value: v, textContent: t })))
const square = async blob => { // any picture, as an icon
  const i = await createImageBitmap(blob), c = el('canvas', { width: 256, height: 256 }), k = 256 / Math.min(i.width, i.height), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'
  g.beginPath(); g.roundRect(0, 0, 256, 256, 59); g.clip(); g.drawImage(i, (256 - i.width * k) / 2, (256 - i.height * k) / 2, i.width * k, i.height * k)
  return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer())
}
// look: gets the package. test: it goes to one's own phone, so it does not matter whose it is, and a version is not needed
export function github({ app, look, test }) {
  const first = $('repo'), codes = $('code'), how = $('how'), no = $('norepo'), wait = $('wait'), go = test ? 'Send to my phone' : 'Go on'; let x = null, turn = 0
  const say = t => { no.textContent = t; no.hidden = !t }, busy = t => { wait.textContent = t; wait.hidden = !t; for (const b of [first, codes, how].filter(Boolean).flatMap(f => [...f.querySelectorAll('button')])) b.disabled = !!t }
  const act = f => async e => { e?.preventDefault(); const mine = ++turn; say(''); try { await f(() => mine === turn) } catch (x) { if (mine === turn) say(x.message || 'That did not work. Try again.') } finally { if (mine === turn) busy('') } }
  first.addEventListener('submit', act(async still => {
    how.hidden = true; if (codes) codes.hidden = true; $('result').replaceChildren()
    const repo = repoOf(first.elements.repo.value); if (!repo) throw new Error(/github\.com\/[^/\s]+\/?$/i.test(first.elements.repo.value.trim()) ? 'That is an account. Open the mod’s own repository on GitHub and copy its address.' : 'Paste the address of a repository, such as github.com/you/your-mod.')
    busy('Asking GitHub…'); const r = await releases(repo, test); if (!still()) return
    if (!r) throw new Error(`There is no public repository named ${repo}.`)
    if (!r.list.length) throw new Error(`${r.name} has no releases yet. On GitHub, publish one with the zip people download, and come back.`)
    r.release = r.list.find(l => usable(l.assets).length); if (!r.release) throw new Error('Its releases have no .zip, .luau or .asi file. The source code GitHub adds by itself does not count.')
    x = r; await (test ? choose : whose)(still)
  }))
  async function whose(still) {
    busy('Looking for your code…'); const r = await post('github', { repo: x.name }); if (!still()) return
    if (r.error) throw new Error(r.error)
    if (r.proven) { codes.hidden = true; return choose(still) }
    const again = !codes.hidden; codes.hidden = false; $('codefile').textContent = r.file; $('codetext').textContent = r.code
    $('addcode').href = `https://github.com/${x.name}/new/${encodeURIComponent(x.branch)}?filename=${r.file}&value=${r.code}`
    if (again) throw new Error(`It is not there yet. It goes in the main folder of ${x.branch}, and GitHub can take five minutes to show it.`)
  }
  $('added')?.addEventListener('click', act(whose))
  // which file of the release, and then what is in it
  async function choose(still) {
    const l = usable(x.release.assets), files = select('file', l.map(a => [a.id, `${a.name} (${(a.size / 1048576).toFixed(1)} MB)`])), rest = el('div')
    files.onchange = act(still => open(still, files, rest))
    how.replaceChildren(el('h3', { textContent: `Release ${x.release.tag}` }), ...(l.length > 1 ? [field('Which file is your mod', files, 'Later releases are followed by this name, whatever version it has.')] : []), rest); how.hidden = false
    await open(still, files, rest)
  }
  async function open(still, files, rest) {
    rest.replaceChildren(); x.asset = x.release.assets.find(a => a.id === Number(files.value)); x.files = null
    const m = await me; if (x.asset.size > (m.trusted && !test ? 300 : 50) << 20) throw new Error(`${x.asset.name} is larger than ${m.trusted && !test ? 300 : 50} MB.`)
    busy(`Getting ${x.asset.name}…`)
    const r = await fetch('/api/repo-file?' + new URLSearchParams({ repo: x.name, tag: x.release.tag, name: x.asset.name })), bytes = r.ok && new Uint8Array(await r.arrayBuffer()); if (!still()) return
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'GitHub did not give the file. Try again.')
    if (x.asset.size && bytes.length !== x.asset.size) throw new Error('The file did not come whole. Try again.')
    x.bytes = bytes; x.files = await unpack(x.asset.name, bytes).catch(e => { throw new Error(`${x.asset.name} cannot be used: ${e.message}.`) })
    if (packed(x.files)) return rest.replaceChildren(el('p', { textContent: 'It is packed for the store already.' }), el('button', { className: 'go', textContent: go }))
    const all = roots([...x.files.keys()]); if (!all.length) throw new Error(`There is no plugins, scripts or mods folder in ${x.asset.name}, nor a .luau or .asi file. If it only has an installer, add a zip with the folders to your release.`)
    const boxes = all.map(r => Object.assign(el('input', { type: 'checkbox', checked: true }), { root: r })), more = el('div')
    const paint = async () => {
      const g = gather(x.files, boxes.filter(b => b.checked).map(b => b.root)), q = await guess(g.own), old = Object.fromEntries(new FormData(how)); if (!still()) return
      x.got = g; more.replaceChildren()
      const icon = [...g.own.keys()].filter(n => /icon[^/]*\.png$/i.test(n)).sort((a, b) => a.length - b.length)[0]; x.icon = icon ? g.own.get(icon) : null
      more.append(el('p', { className: 'dim', textContent: `${g.own.size} files go in the game’s folder.${g.theirs.length ? ` Left out, because they are part of VISE, phone-kit or the store: ${g.theirs.slice(0, 6).join(', ')}${g.theirs.length > 6 ? ` and ${g.theirs.length - 6} more` : ''}.` : ''}` }))
      if (!app) {
        const at = x.name.split('/')[1], id = at.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 40)
        more.append(field('Its name', el('input', { name: 'name', required: true, maxLength: 40, value: old.name || at.replace(/[-_]+/g, ' ').slice(0, 40) })), field('Its name in files', el('input', { name: 'id', required: true, maxLength: 40, value: old.id || id, pattern: '[a-z][a-z0-9_]+' }), test ? 'Small letters, digits and _. The same one as in the store, if it is there.' : 'Small letters, digits and _. It cannot be changed later.'))
      }
      const names = el('datalist', { id: 'apps' }, ...q.apps.map(a => el('option', { value: a }))), phone = el('input', { name: 'phone_app', required: true, maxLength: 60, value: old.phone_app || q.apps[0] || '', pattern: '[\\w.\\-]+' }); phone.setAttribute('list', 'apps')
      more.append(field('Its app on the phone', phone, q.apps.length ? 'Found in your scripts: the name you give to app_add, or its folder in phone_kit/apps with pk_ in front.' : 'We found none in your files. It is the name your mod gives to app_add. Without an icon of its own on the phone in the game, the store cannot open it.'), names)
      if (q.plugins.length > 1) more.append(field('The plugin that runs it', select('plugin', q.plugins.map(p => [p, p]))))
      else more.append(el('input', { type: 'hidden', name: 'plugin', value: q.plugins[0] }))
      if (!x.icon && !how.dataset.icon) more.append(field('Its icon', el('input', { type: 'file', name: 'icon', accept: 'image/*', required: true }), test ? 'Any square picture.' : 'Any square picture. You can change it in the next step.'))
      more.append(el('button', { className: 'go', textContent: go }))
    }
    if (all.length > 1) rest.append(el('fieldset', { className: 'folders' }, el('legend', { textContent: 'Folders that go in the game' }), ...boxes.map(b => { b.onchange = paint; return el('label', { className: 'tick' }, b, el('span', { textContent: `${b.root.at || 'The main folder'} (${b.root.n} files)` })) })))
    rest.append(more); await paint()
  }
  how.addEventListener('submit', act(async still => {
    if (!x?.files) return
    busy('Packing…')
    const f = Object.fromEntries(new FormData(how)), from = { repo: x.name, id: x.id, tag: x.release.tag, file: x.asset.id, asset: pattern(x.asset.name), notes: plain(x.release.body).slice(0, 800) }, id = packed(x.files)
    let bytes = x.bytes
    if (id) { if (app && id !== app) throw new Error(`This zip is of ${id}, not ${app}.`); from.setup = { packed: true } }
    else {
      const version = versionOf(x.release.tag, x.asset.name) ?? (test ? '1.0' : null), to = app || f.id; if (!version) throw new Error(`Release ${x.release.tag} has no version in its name. Name it like v1.2 on GitHub.`)
      if (!goodId(to)) throw new Error('Its name in files can only have small letters, digits and _, and starts with a letter.')
      if (!x.got.own.size) throw new Error('Choose a folder.')
      const pic = f.icon?.size ? await square(f.icon) : how.dataset.icon ? new Uint8Array(await fetch('/' + how.dataset.icon).then(r => r.arrayBuffer())) : await square(new Blob([await x.icon.read()]))
      from.setup = { from: [...how.querySelectorAll('.folders input')].filter(b => b.checked).map(b => b.root), plugin: f.plugin, phone_app: f.phone_app }
      if (!how.querySelector('.folders')) from.setup.from = roots([...x.files.keys()])
      from.setup.from = from.setup.from.map(r => ({ at: pattern(r.at), loose: r.loose }))
      bytes = await writeZip(wrap(x.got, { id: to, name: how.dataset.name || f.name.trim(), version, plugin: f.plugin, phone_app: f.phone_app }, pic))
    }
    if (still()) { await look(new File([bytes], x.asset.name), from); $('result').scrollIntoView({ block: 'nearest' }) }
  }))
}
