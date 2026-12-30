import assert from 'node:assert/strict'
import {digest} from '../portability/standards.mjs'
// Pure format conversion only. The caller must obtain the release through its authorised workflow.
export function modulesForReview(learner,row){
 assert.equal(digest(JSON.stringify(learner)),row.projected)
 assert.equal(learner.version,row.version)
 assert.equal(learner.classes.length,row.classes)
 return {title:learner.title,version:learner.version,modules:learner.classes}
}
