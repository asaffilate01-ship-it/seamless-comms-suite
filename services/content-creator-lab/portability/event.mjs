import {learningStore} from './learning-store.mjs'
// Only allow server-selected codes and numbers here. No free text, marks commentary or media.
export function recordEvent(db,scope,registration,category,verb='experienced',score){
 const {org,tenant,id}=scope
 const homePage='https://omniqora.itechlounge.co.uk/education/'+org+'/'+tenant
 if(!/^[a-z0-9.-]{1,96}$/.test(category))throw Error('Invalid activity')
 const statement={
  actor:{objectType:'Agent',account:{homePage,name:id}},
  verb:{id:'http://adlnet.gov/expapi/verbs/'+verb},
  object:{objectType:'Activity',id:homePage+'/'+registration},
  context:{registration,extensions:{'https://omniqora.itechlounge.co.uk/activity':category}},
  timestamp:new Date().toISOString(),
  ...(score?{result:{score:{min:0,raw:score.raw,max:score.max,scaled:score.raw/score.max}}}:{})
 }
 const response=learningStore(db,scope)({org,tenant,path:'/statements',method:'POST',
  headers:{'X-Experience-API-Version':'1.0.3'},body:JSON.stringify(statement)})
 if(!response.ok)throw Error('Activity persistence failed')
}
