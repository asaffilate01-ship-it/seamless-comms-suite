import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {catalog} from '../catalog.js'
import {pack,plans} from '../curriculum/pilots.mjs'
import {airPlans} from '../curriculum/aviation.mjs'
import {specialCourse} from '../curriculum/programmes.mjs'
import {bankFor} from './practice.mjs'
import {buildSet,digest} from './standards.mjs'
// Never overwrite an existing review set or auto-promote a release.
const out=process.argv[2],index=[]
mkdirSync(out,{mode:0o700})
async function build(org,plan,course,bank){
 const {bytes,report}=await buildSet(course,bank)
 const name=org+'-'+plan+'.zip'
 writeFileSync(join(out,name),bytes,{mode:0o600,flag:'wx'})
 index.push({org,plan,name,title:course.title,version:course.version,package:digest(bytes),...report})
}
for(const [org,c] of Object.entries(catalog))await build(org,'template',c)
for(const [id,,orgs] of [...plans,...airPlans,['year','','skillfinch unipathway']])
 for(const org of orgs.split(' '))await build(org,id,specialCourse(org,id)??pack(id,org),bankFor(org,id))
writeFileSync(join(out,'inventory.json'),JSON.stringify(index,null,2),{mode:0o600,flag:'wx'})
console.log(index.length,'candidate sets built')
