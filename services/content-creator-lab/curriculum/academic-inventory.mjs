import {readFileSync} from 'node:fs'
import {inventory,digest} from './academic-review.mjs'
const [manifest,baseline,source,packageFile]=process.argv.slice(2)
const read=f=>JSON.parse(readFileSync(f,'utf8'))
const m=read(manifest)
const fingerprint=inventory(m,read(baseline))
if(digest(readFileSync(source))!==m.source||digest(readFileSync(packageFile))!==m.bundle)throw Error('Source or course changed')
console.log(JSON.stringify({fingerprint,rows:m.rows.length,decision:'inventory_only',publish:false}))
