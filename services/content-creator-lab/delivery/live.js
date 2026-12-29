export function livePanel({add,body,role,request,base}){
 const root=add(body,'details'), tutor=role==='tutor'
 root.className='live-class'
 add(root,'summary','Live classroom')
 const label=add(root,'output','Open to check the current lesson'), stage=add(root,'section'), controls=add(root,'div')
 stage.setAttribute('aria-live','polite')
 let last, timer, expiry, epoch=0, busy=false
 function blank(message){
  last=null;stage.replaceChildren();controls.replaceChildren();label.textContent=message
 }
 function button(text,command,disabled=false){
  const b=add(controls,'button',text)
  b.type='button';b.disabled=disabled
  b.onclick=()=>typeof command==='function'?command():update(command)
 }
 function draw(s){
  const changed=!last||s.revision!==last.revision||s.active!==last.active||s.available!==last.available
  last=s
  if(changed){stage.replaceChildren();controls.replaceChildren()}
  if(!s.active){
   label.textContent=s.available?'Scheduled session ready':'Waiting for an active scheduled class'
   if(changed&&s.available)button('Start lesson',{action:'start'})
   return
  }
  const c=s.counts??{}
  label.textContent='Lesson '+s.lesson+' · Slide '+(s.position+1)+' of '+s.total+
    (tutor?' · Ready '+(c.ready||0)+' · Repeat '+(c.repeat||0)+' · Help '+(c.help||0):
    ' · Response '+(s.signal||'none'))
  if(!changed)return
  add(stage,'h2',s.title);add(stage,'p',s.body)
  if(stage.requestFullscreen)button('Full screen',()=>stage.requestFullscreen().catch(()=>{}))
  if(tutor&&s.owner){
   button('Previous',{action:'move',position:s.position-1},s.position===0)
   button('Next',{action:'move',position:s.position+1},s.position===s.total-1)
   button('End lesson',{action:'stop'})
  }else if(!tutor){
   for(const [text,value] of [['Ready','ready'],['Repeat','repeat'],['Need help','help'],['Clear','clear']])
    button(text,{action:'signal',value})
  }
 }
 async function update(command){
  if(busy||!root.open||!root.isConnected)return
  busy=true;clearTimeout(timer)
  const token=epoch
  try{
   const input=command??(last?.owner?{action:'heartbeat'}:null)
   const s=await request(base+'/live',input?{...input,revision:last.revision}:undefined)
   if(token!==epoch||!root.isConnected)return
   clearTimeout(expiry);draw(s)
   expiry=setTimeout(()=>blank('Connection interrupted. Checking access…'),15000)
  }catch{if(token===epoch)blank('Access or slide changed. Checking again…')}
  finally{
   if(epoch===token){
    busy=false
    if(root.open&&root.isConnected)timer=setTimeout(()=>update(),5000)
   }
  }
 }
 root.ontoggle=()=>{
  epoch++;busy=false;clearTimeout(timer);clearTimeout(expiry)
  blank('Checking classroom access…')
  if(root.open)update()
 }
}
