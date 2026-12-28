// Runs before what Vercel kept is sent, so opening the store in the game can be counted without waking the database.
// Whatever happens here, the catalogue is sent.
import { saw } from './lib/active.mjs'
export const config = { matcher: '/catalog.json' }
export default function middleware(q, ctx) {
  try { ctx.waitUntil(saw(q.headers.get('user-agent'), q.headers.get('x-real-ip'), { apps: q.headers.get('x-vi-apps'), again: q.headers.get('x-vi-again') === '1' }).then(ok => ok && console.log('active: counted'), e => console.error('active:', e.message))) } catch {}
}
