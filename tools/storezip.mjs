// The zip of App Store VI itself, looked at in the browser and again on the site. It has to be signed with its maker's
// key (tools/sign.mjs of that project), as the store in the game demands before it replaces itself.
import { readZip } from './zip.mjs'
const PUBLIC = 'a6d3e5d70c15b6f19ae418eacbedec4f83e91791d5dd91c7a46244c84c64ba99a32b319e17023f757ee639359fc86eb7232f7d1cde314eec15d98b0cd048f538'
export const ID = 'app_store_vi'
const hex = s => Uint8Array.from(s.match(/../g) ?? [], x => parseInt(x, 16)), text = b => new TextDecoder().decode(b)
export async function checkStore(bytes, key = PUBLIC) {
  const no = (...errors) => ({ ok: false, errors })
  let z; try { z = await readZip(bytes) } catch (e) { return no(`The zip cannot be read: ${e.message}.`) }
  const list = z.get('AppStoreVI/update.json'), sig = z.get('AppStoreVI/update.sig')
  if (!list || !sig) return no('This is not a zip of App Store VI, or it is from before 1.0: AppStoreVI/update.json is not in it.')
  try {
    const l = await list.read(), k = await crypto.subtle.importKey('raw', Uint8Array.from([4, ...hex(key)]), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, hex(text(await sig.read()).trim()), l)) return no('The signature is not right. Pack it again on the PC that has the key.')
    const j = JSON.parse(text(l)), names = Object.entries(j.files)
    if (!/^\d+(\.\d+){1,3}$/.test(j.version) || !j.files['plugins/AppStoreVI.asi']) return no('Its list of files is not whole.')
    for (const [n, sum] of names) {
      const f = z.get(n), b = f && new Uint8Array(await crypto.subtle.digest('SHA-256', await f.read()))
      if (!b || [...b].map(x => x.toString(16).padStart(2, '0')).join('') !== sum) return no(`${n} is not the file that was signed. Pack it again.`)
    }
    return { ok: true, errors: [], version: j.version, count: names.length }
  } catch (e) { return no(`The zip cannot be read: ${e.message}.`) }
}
