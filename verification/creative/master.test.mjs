import assert from 'node:assert/strict'
import {test} from 'node:test'
import {reviewFile} from '../../src/modules/creative/master.ts'
const data=new TextEncoder().encode("0000ftypisom0000")
const fixture={file:new Blob([data],{type:"video/mp4"}),job:crypto.randomUUID(),requestId:crypto.randomUUID(),source:"omniqora.learn",digest:Buffer.from(await crypto.subtle.digest('SHA-256',data)).toString('hex')}
const check=d=>reviewFile(d,fixture.requestId,fixture.source)
test("accept matching bytes for temporary review",async()=>{
 assert.equal((await check(fixture)).sha,fixture.digest)
})
test("reject cross-brief, cross-purpose, invalid file and changed bytes",async()=>{
 for(const change of [{source:"omniqora.ads"},{requestId:crypto.randomUUID()},{digest:""},{job:"../"},{file:new Blob([data])},{file:new Blob(["invalid file contents"],{type:"video/mp4"})}])await assert.rejects(check({...fixture,...change}))
})
