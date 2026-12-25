// Zip files, read and written with nothing but what browsers and Node have. The site checks an app with the same code
// the site uses. Reading trusts nothing: sizes, names and counts are limits, not hints.
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
export function crc32(b) { let c = ~0; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0 }

async function through(stream, bytes, most) {
  const out = [], reader = new Blob([bytes]).stream().pipeThrough(stream).getReader()
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    n += value.length
    if (n > most) { await reader.cancel(); throw new Error('a file is larger than the zip says') }
    out.push(value)
  }
  const all = new Uint8Array(n); let at = 0
  for (const v of out) { all.set(v, at); at += v.length }
  return all
}
export const LIMITS = { files: 3000, total: 400 << 20 }
// name -> { size, read() }
export async function readZip(bytes, limits = LIMITS) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let e = bytes.length - 22
  while (e >= 0 && e > bytes.length - 65558 && v.getUint32(e, true) !== 0x06054b50) e--
  if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw new Error('this is not a zip file')
  const count = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true)
  if (count === 0xffff || p === 0xffffffff) throw new Error('zip64 files are not supported')
  if (count > limits.files) throw new Error(`more than ${limits.files} files`)
  const files = new Map(), seen = new Set(); let total = 0
  for (let i = 0; i < count; i++) {
    if (p + 46 > bytes.length || v.getUint32(p, true) !== 0x02014b50) throw new Error('the zip file is damaged')
    const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true)
    const packed = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true), n = v.getUint16(p + 28, true)
    const mode = v.getUint32(p + 38, true) >>> 16, at = v.getUint32(p + 42, true)
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + n)).replaceAll('\\', '/')
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
    if (flags & 1) throw new Error('the zip file has a password')
    if ((mode & 0xf000) === 0xa000) throw new Error('links are not allowed in the zip')
    if (!/^[^\u0000-\u001f:*?"<>|]+$/.test(name) || name.startsWith('/') || name.split('/').some(s => s === '..' || s === '.')) throw new Error('a file name in the zip is not allowed')
    if (name.endsWith('/')) continue
    if (name.split('/').some(s => s === '' || /[. ]$/.test(s))) throw new Error('a file name in the zip is not allowed')
    if (/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/.test(name)) continue
    if (seen.has(name.toLowerCase())) throw new Error('two files in the zip have the same name')
    seen.add(name.toLowerCase())
    total += size
    const where = () => {
      if (at + 30 > bytes.length || v.getUint32(at, true) !== 0x04034b50) throw new Error('the zip file is damaged')
      const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true)
      return [from, from + packed]
    }
    if (total > limits.total) throw new Error('too large when unpacked')
    files.set(name, { size, crc, method, raw() { return bytes.subarray(...where()) }, async read() {
      const raw = this.raw()
      let d
      if (method === 0) d = raw
      else if (method === 8) d = await through(new DecompressionStream('deflate-raw'), raw, size)
      else throw new Error('the zip uses a method that is not supported: make it with Windows (Compress to ZIP)')
      if (d.length !== size || crc32(d) !== crc) throw new Error('the zip file is damaged')
      return d
    } })
  }
  return files
}
// files: [name, bytes or a file of readZip, which stays packed as it is][]
export async function writeZip(files) {
  const parts = [], dir = [], enc = new TextEncoder(); let at = 0
  for (const [name, data] of files) {
    const n = enc.encode(name), was = !(data instanceof Uint8Array), crc = was ? data.crc : crc32(data), size = was ? data.size : data.length
    let body = was ? data.raw() : await through(new CompressionStream('deflate-raw'), data, Infinity), method = was ? data.method : 8
    if (!was && body.length >= size) { body = data; method = 0 }
    const head = (central) => {
      const h = new DataView(new ArrayBuffer(central ? 46 : 30)); let o = 0
      const u16 = x => { h.setUint16(o, x, true); o += 2 }, u32 = x => { h.setUint32(o, x, true); o += 4 }
      u32(central ? 0x02014b50 : 0x04034b50); if (central) u16(20)
      u16(20); u16(0x800); u16(method); u16(0); u16(0x5c21); u32(crc); u32(body.length); u32(size); u16(n.length); u16(0)
      if (central) { u16(0); u16(0); u16(0); u32(0); u32(at) }
      return new Uint8Array(h.buffer)
    }
    dir.push(head(true), n); const l = head(false); parts.push(l, n, body); at += l.length + n.length + body.length
  }
  const size = dir.reduce((s, d) => s + d.length, 0), end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true)
  return new Uint8Array(await new Blob([...parts, ...dir, end.buffer]).arrayBuffer())
}
