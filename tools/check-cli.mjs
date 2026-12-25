// node tools/check-cli.mjs my_app.zip [--trusted]
import { readFileSync } from 'node:fs'
import { check } from './check.mjs'
let bad = false
for (const f of process.argv.slice(2).filter(a => !a.startsWith('--'))) {
  const r = await check(readFileSync(f), { trusted: process.argv.includes('--trusted') })
  console.log(`${r.ok ? 'OK ' : 'NO '} ${f}: ${r.app?.name ?? '?'} ${r.app?.version ?? ''} (${r.id}, ${r.risk}, ${r.files.length} files, ${r.parts.length} inner apps)`)
  for (const e of r.errors) console.log('   -', e)
  for (const e of r.warnings) console.log('   ~', e)
  bad ||= !r.ok
}
process.exitCode = bad ? 1 : 0
