// Embedded in the handout. Only the hosting LMS supplies identity and temporary credentials.
export async function launch(cmi5){
 const status=document.createElement('output'),exit=document.createElement('button'),retry=document.createElement('button')
 status.setAttribute('role','status')
 exit.textContent='Save and exit';retry.textContent='Retry sync'
 document.querySelector('header').after(status,exit,retry)
 exit.disabled=true;retry.hidden=true
 status.textContent='Connecting to your learning record…'
 const validate=ok=>{if(!ok)throw Error('Launch rejected')}
 try{
  const q=new URLSearchParams(location.search)
  const get=k=>{validate(q.getAll(k).length===1&&q.get(k));return q.get(k)}
  const secure=s=>{const u=new URL(s);validate(u.protocol==='https:'&&!u.username&&!u.password&&!u.hash);return u}
  const endpoint=secure(get('endpoint')),registration=get('registration'),actor=JSON.parse(get('actor'))
  const activityId=get(cmi5?'activityId':'activity_id')
  validate(!endpoint.search&&/^https?:/.test(activityId)&&/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(registration))
  validate((!actor.objectType||actor.objectType==='Agent')&&(actor.account?.name||actor.mbox||actor.openid||actor.mbox_sha1sum))
  if(!endpoint.pathname.endsWith('/'))endpoint.pathname+='/'
  const options={cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'}
  let auth
  if(cmi5){
   const url=secure(get('fetch'))
   validate(url.origin===endpoint.origin)
   const response=await fetch(url,{...options,method:'POST'})
   validate(response.ok)
   const token=(await response.json())['auth-token']
   // cmi5 §8.2.1 supplies the Base64 credential. Some hosts already prefix it.
   validate(typeof token==='string')
   // Keep existing prefixed Basic and legacy Bearer launch responses intact.
   auth=/^[A-Za-z0-9+/]+={0,2}$/.test(token)?'Basic '+token:token
  }else auth=get('auth')
  validate(typeof auth==='string'&&/^(Basic|Bearer) [^\s]+$/i.test(auth))
  const call=(path,method='GET',body,condition={})=>fetch(new URL(path,endpoint),{...options,method,
   headers:{Authorization:auth,'X-Experience-API-Version':'1.0.3',...condition,...(body?{'Content-Type':'application/json'}:{})},
   body:body?JSON.stringify(body):undefined,keepalive:method==='PUT'})
  const state=id=>'activities/state?'+new URLSearchParams({activityId,agent:JSON.stringify(actor),registration,stateId:id})
  const prefix='https://w3id.org/xapi/cmi5/',template=cmi5?await (async()=>{
   const res=await call(state('LMS.LaunchData'));validate(res.ok)
   const d=await res.json()
   validate(['Normal','Review','Browse'].includes(d.launchMode)&&d.contextTemplate?.extensions?.[prefix+'context/extensions/sessionid'])
   return d
  })():{launchMode:'Normal',contextTemplate:{}}
  const normal=template.launchMode==='Normal',start=Date.now(),object={objectType:'Activity',id:activityId}
  const path=state('Omniqora.progress.v1'),saved=await call(path)
  validate(saved.ok||saved.status===404)
  let etag=saved.headers.get('ETag'),done=new Set(),completed=false
  if(saved.ok){
   const p=await saved.json()
   validate(p.edition===data.version&&Array.isArray(p.done)&&p.done.every(n=>Number.isInteger(n)&&data.classes[n])&&Number.isInteger(p.i)&&Number.isInteger(p.j)&&data.classes[p.i]?.slides[p.j])
   done=new Set(p.done);completed=done.size===data.classes.length
   i=p.i;j=p.j;$('classes').selectedIndex=i;show()
  }
  const pending=[]
  let sending=false,closing=false,closed=false,conflict=false
  async function reconcile(task){
   const current=await call(path)
   validate(current.ok)
   const tag=current.headers.get('ETag'),p=await current.json(),expected=task.body
   validate(tag)
   if(!p||Object.keys(p).length!==Object.keys(expected).length||
     p.edition!==expected.edition||p.i!==expected.i||p.j!==expected.j||
     JSON.stringify(p.done)!==JSON.stringify(expected.done))return false
   etag=tag
   return true
  }
  function event(verb,result,defined=true){
   const context=structuredClone(template.contextTemplate)
   context.registration=registration
   if(cmi5&&defined){
    const acts=context.contextActivities??={}
    acts.category=[...(acts.category||[]),{id:prefix+'context/categories/cmi5'}]
    if(verb==='completed')acts.category.push({id:prefix+'context/categories/moveon'})
   }
   const id=crypto.randomUUID()
   pending.push({path:'statements?statementId='+id,body:{id,actor,object,context,verb:{id:'http://adlnet.gov/expapi/verbs/'+verb},timestamp:new Date().toISOString(),result}})
  }
  async function flush(){
   if(sending||closed||conflict)return
   sending=true
   try{
    while(pending.length){
     const task=pending[0]
     const res=await call(task.path,'PUT',task.body,task.state?(etag?{'If-Match':etag}:{'If-None-Match':'*'}):{})
     if(task.state&&(res.status===412||res.ok&&!res.headers.get('ETag'))){
      // A lost response may leave our own PUT committed under a new ETag.
      // Never retry with a fresh validator unless the entire document matches.
      if(!await reconcile(task)){
       conflict=true;exit.disabled=true;retry.hidden=true
       status.textContent='Progress changed elsewhere. Reopen from the LMS to resume.'
       return
      }
     }else{
      validate(res.ok)
      if(task.state)etag=res.headers.get('ETag')
     }
     pending.shift()
    }
    retry.hidden=true
    if(closing){closed=true;status.textContent='Session saved. You may close this window.'}
    else{status.textContent=completed?'Course completed · Progress saved':'Connected · Progress saved';exit.disabled=false}
   }catch{status.textContent='Sync paused. Keep this page open and retry.';retry.hidden=false}
   finally{sending=false}
  }
  function visit(){
   if(closing||conflict)return
   event('experienced',{response:'lesson '+(i+1)+' slide '+(j+1)},false)
   if(normal){
    if(j===data.classes[i].slides.length-1)done.add(i)
    pending.push({state:true,path,body:{edition:data.version,i,j,done:[...done]}})
    if(!completed&&done.size===data.classes.length){
     completed=true
     event('completed',{completion:true,duration:'PT'+((Date.now()-start)/1000).toFixed(3)+'S'})
    }
   }
   flush()
  }
  const close=()=>{
   if(closing||conflict)return
   closing=true;exit.disabled=true
   event('terminated',{duration:'PT'+((Date.now()-start)/1000).toFixed(3)+'S'})
   flush()
  }
  event('initialized')
  for(const name of ['next','back','classes'])$(name).addEventListener(name==='classes'?'change':'click',visit)
  $('choices').addEventListener('click',e=>{
   if(!closing&&!conflict&&e.target.tagName==='BUTTON'){event('answered',{response:String(answers[i]),success:answers[i]===data.classes[i].practice?.correct},false);flush()}
  })
  for(const name of ['experiment','save'])$(name).addEventListener('click',e=>{
   if(!closing&&!conflict&&e.target.tagName==='BUTTON'){event('interacted',{response:name+' '+(i+1)},false);flush()}
  })
  retry.onclick=flush;exit.onclick=close
  addEventListener('online',flush);addEventListener('pagehide',close)
  addEventListener('beforeunload',e=>{if(!conflict&&pending.length){e.preventDefault();e.returnValue=''}})
  visit()
 }catch{status.textContent='Tracking unavailable. Reopen from your LMS with a valid launch.'}
}
