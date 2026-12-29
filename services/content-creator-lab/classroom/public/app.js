'use strict'
const $=id=>document.getElementById(id),show=(id,yes)=>$(id).hidden=!yes
const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el}
const row=()=>{const el=make('div');el.className='row';return el}
let who='',teacher=false,student=false,cur,events,playing=null,history=[],lastQ='',lastLibrary='',connected=false
let mic=null,speaker=null,nextTime=0,sequence=0,pending=Promise.resolve(),backlog=0,beat,hadOwner=false
const notice=msg=>{$('notice').textContent=msg;show('notice',!!msg)}
const safely=fn=>async e=>{e?.preventDefault?.();notice('');try{await fn(e)}catch(err){notice(err.message||'Action failed')}}
const click=(id,fn)=>$(id).onclick=safely(fn)
const btn=(label,fn)=>{let b=make('button',label);b.type='button';b.onclick=safely(fn);return b}
async function api(path,obj){
 const res=await fetch(path,obj===undefined?{}:{method:'POST',body:JSON.stringify(obj),headers:{'Content-Type':'application/json'}})
 const value=await res.json()
 if(!res.ok)throw Error(value.error||'Request failed')
 return value
}
const act=(op,data={})=>api('/action',{op,...data})
const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t)%60].map(n=>String(n).padStart(2,'0')).join(':')
function draw(s){
 $('meta').textContent='Class  /  '+s.area+'   ·   CHAPTER '+s.ch+'   /   '+s.lesson
 $('headline').textContent=s.title;$('body').textContent=s.body
 $('solution').textContent=s.answer||'';show('solution',s.answer)
 $('position').textContent='Slide '+(s.index+1)+' / '+s.total
 $('choices').replaceChildren()
 for(const [i,x] of (s.options||[]).entries()){
  const b=btn('ABC'[i]+'    '+x,()=>act('vote',{index:i,slide:s.index}))
  b.disabled=!!playing||!student||cur.status!=='live'||!!s.answer
  if(!playing&&cur.vote===i)b.className='selected'
  $('choices').append(b)
 }
}
function paintQA(list){
 $('feed').replaceChildren()
 if(!list.length)$('feed').append(make('p','No shared answers yet.'))
 for(const q of [...list].reverse()){
  const el=row();el.append(make('strong',q.question),make('p',q.answer));$('feed').append(el)
 }
}
function queue(){
 $('hands').replaceChildren()
 for(let x of cur.hands)$('hands').append(btn(x+' · acknowledge hand',()=>act('clear',{who:x})))
 const q=$('queue')
 for(const el of [...q.children])if(!cur.queue.some(x=>x.id===el.id))el.remove()
 for(const x of cur.queue){
  if($(x.id))continue
  const el=row();el.id=x.id
  const prompt=make('textarea'),response=make('textarea')
  prompt.value=x.text;prompt.maxLength=400;response.maxLength=800;response.placeholder='Answer without identifying details'
  prompt.ariaLabel='Edit question';response.ariaLabel='Answer'
  el.append(make('strong','Private · '+x.who),make('p','Edit before sharing with the class and any active recording.'),prompt,response,
   btn('Share answer',()=>act('answer',{id:x.id,text:prompt.value,answer:response.value})),btn('Dismiss',()=>act('ignore',{id:x.id})))
  q.append(el)
 }
}
function render(){
 const live=cur.status==='live',own=teacher&&cur.owner
 $('status').textContent=(connected?'Connected':'Reconnecting')+' · '+who+' · '+cur.active+' seats'
 $('banner').className=cur.recording?'rec':''
 $('banner').textContent=(cur.recording?'● RECORDING · Tutor microphone, slides and shared answers. ':'')+cur.mode+' · '+cur.status+(live?(cur.audio?' · Audio streaming':' · No incoming audio'):'')+(playing?' · Viewing replay':'')
 if(hadOwner&&!own){stopMic();show('capture',false)}
 hadOwner=own
 if(!live&&speaker)mute()
 show('tools',teacher&&!playing);show('decktools',teacher&&!playing)
 show('ask',student&&live&&!playing);show('listen',student&&live&&!playing)
 show('queue',own&&!playing);show('hands',own&&!playing)
 show('archive',who!=='display'&&!playing)
 show('layout',teacher||live||playing)
 $('layout').className=who==='display'?'project':''
 if(teacher){
  if(live)$('mode').value=cur.mode
  $('start').disabled=live||!connected;$('mode').disabled=live
  $('record').disabled=!own||(!mic&&!cur.recording)||!connected;$('end').disabled=!own
  $('mic').disabled=!own||!connected;$('mic').textContent=mic?'Mute microphone':'Start microphone'
  $('record').textContent=cur.recording?'Stop recording':'Record lesson'
  $('record').className=cur.recording?'danger':''
  $('reveal').disabled=!own||!cur.slide.answerable||cur.show
  $('prev').disabled=cur.slide.index===0;$('next').disabled=cur.slide.index>=cur.slide.total-1
  $('totals').textContent=cur.counts.map((n,i)=>'ABC'[i]+' '+n).join(' · ')
  if(!$('chapter').options.length)for(const x of cur.chapters)$('chapter').add(new Option(x.ch+' · '+x.lesson,x.i))
  $('chapter').selectedIndex=cur.slide.ch-1
  if(own)queue();else $('queue').replaceChildren()
 }
 $('hand').textContent=cur.hand?'Lower hand':'Raise hand'
 if(playing&&!teacher&&!cur.records.some(r=>r.id===playing)){$('back').click();return}
 if(!playing){draw(cur.slide);paintQA(cur.published)}
 const key=JSON.stringify(cur.records)
 if(key!==lastLibrary){lastLibrary=key;library()}
}
function join(data){
 who=data.who;student=who.startsWith('seat-');teacher=who==='tutor';cur=data
 show('gate',false);show('room',true);show('exit',true);render()
 events=new EventSource('/events')
 events.addEventListener('state',e=>{connected=true;cur=JSON.parse(e.data);render()})
 events.addEventListener('audio',e=>{if(speaker&&!playing)playChunk(JSON.parse(e.data))})
 events.onerror=()=>{connected=false;render();api('/me').catch(e=>{if(e.message.includes('Sign in'))location.reload()})}
 beat=setInterval(async()=>{if(teacher&&cur.owner)try{await act('pulse')}catch(e){notice(e.message)}},10000)
}
$('login').onsubmit=safely(async()=>{await api('/login',{key:$('key').value.trim()});$('key').value='';join(await api('/me'))})
click('exit',async()=>{if(cur.owner&&!confirm('End this live session and sign out?'))return;await stopMic();await api('/logout',{});location.reload()})
click('start',async()=>{sequence=(await act('start',{mode:$('mode').value})).seq})
click('end',async()=>{if(confirm('End the room and finish any active recording?')){await stopMic();await act('end')}})
click('hand',()=>act('hand'))
$('ask').onsubmit=safely(async()=>{await act('ask',{text:$('query').value});$('query').value='';notice('Sent privately to your tutor.')})
const move=index=>act('slide',{index})
click('prev',()=>move(cur.slide.index-1));click('next',()=>move(cur.slide.index+1))
$('chapter').onchange=safely(()=>move(+$('chapter').value))
click('reveal',()=>act('show'))
click('full',()=>$('stage').requestFullscreen())
document.addEventListener('keydown',e=>{if(teacher&&!playing&&['ArrowRight','ArrowLeft'].includes(e.key)&&!e.target.closest('input,textarea,button,select,audio'))$(e.key==='ArrowRight'?'next':'prev').click()})
function mute(){speaker?.close();speaker=null;nextTime=0;$('sound').textContent='Listen remotely'}
click('sound',async()=>{if(speaker)return mute();speaker=new AudioContext();await speaker.resume();$('sound').textContent='Mute remote audio'})
function playChunk(str){
 const bytes=Uint8Array.from(atob(str),c=>c.charCodeAt(0)),pcm=new Int16Array(bytes.buffer)
 let b=speaker.createBuffer(1,pcm.length,16000),out=b.getChannelData(0)
 for(let j=0;j<pcm.length;j++)out[j]=pcm[j]/32768
 const src=speaker.createBufferSource();src.buffer=b;src.connect(speaker.destination)
 const now=speaker.currentTime;if(nextTime<now||nextTime>now+2)nextTime=now+.45
 src.start(nextTime);nextTime+=b.duration
}
async function stopMic(){
 if(mic){const old=mic;mic=null;old.node.port.onmessage=null;old.stream.getTracks().forEach(t=>t.stop());await old.ctx.close()}
 await pending
 if(teacher)$('mic').textContent='Start microphone'
}
async function micFault(msg){
 notice(msg);await stopMic()
 if(cur?.owner)await act('muted').catch(()=>{})
 if(cur)render()
}
click('mic',async()=>{
 if(mic){await stopMic();await act('muted');render();return}
 if(!navigator.mediaDevices?.getUserMedia)throw Error('Use localhost or HTTPS with microphone access.')
 const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}})
 let ctx
 try{
  ctx=new AudioContext({sampleRate:16000});await ctx.resume()
  await ctx.audioWorklet.addModule('/mic.js')
  const node=new AudioWorkletNode(ctx,'class-mic')
  sequence=(await act('pulse')).seq
  mic={ctx,node,stream};let current=mic
  stream.getAudioTracks()[0].onended=()=>micFault('Microphone disconnected. Check the recording before resuming.')
  node.port.onmessage=e=>{
   if(current!==mic)return
   if(backlog>12){void micFault('Upload is falling behind. Microphone paused.');return}
   backlog++
   pending=pending.then(async()=>{
    const res=await fetch('/pcm',{method:'POST',body:e.data.buffer,headers:{'X-Sequence':String(sequence)},signal:AbortSignal.timeout(7000)})
    if(!res.ok)throw Error('Audio interrupted. Check the network and restart the microphone.')
    sequence++
   }).catch(e=>{if(mic===current)void micFault(e.message)}).finally(()=>backlog--)
  }
  ctx.createMediaStreamSource(stream).connect(node);node.connect(ctx.destination);render()
 }catch(e){stream.getTracks().forEach(t=>t.stop());ctx?.close();throw e}
})
click('record',async()=>{
 if(cur.recording){await pending;await act('stop');return}
 $('title').value=cur.slide.lesson+' · '+new Date().toLocaleDateString()
 $('noticeCheck').checked=false;show('capture',$('capture').hidden)
})
$('capture').onsubmit=safely(async()=>{if(!mic)throw Error('Start microphone first.');await act('record',{notice:$('noticeCheck').checked,title:$('title').value});show('capture',false)})
function library(){
 const box=$('library');box.replaceChildren()
 if(!cur.records.length)box.append(make('p',teacher?'Recordings appear here after you stop the recording.':'No recordings have been released yet.'))
 for(const r of [...cur.records].reverse()){
  const el=row()
  el.append(make('strong',r.title+' · '+clock(r.seconds)),make('p',(r.released?'Released':'Private draft')+(r.interrupted?' · recovered after interruption':'')),btn('Play lesson',()=>replay(r.id)))
  if(teacher){
   if(r.released)el.append(btn('Withdraw',()=>act('withdraw',{id:r.id})))
   else{
    const cap=make('input');cap.type='file';cap.accept='.vtt';cap.ariaLabel='Reviewed WebVTT captions'
    const ref=make('input');ref.placeholder='Private consent record reference';ref.ariaLabel=ref.placeholder
    const details=make('details');details.append(make('summary','Review and release'),make('p','Check all audio, shared answers, permissions and caption timing. Attach reviewed WebVTT captions. Release gives every current and future seat on this server access.'),cap,ref,
     btn('Confirm review and release',async()=>{
      if(!cap.files[0])throw Error('Select captions first.')
      if(confirm('Release to this entire room after checking captions and permissions?'))await act('release',{id:r.id,vtt:await cap.files[0].text(),consent:ref.value,approved:true})
     }),btn('Delete draft',()=>{if(confirm('Permanently delete this private recording?'))return act('delete',{id:r.id})}))
    el.append(details)
   }
  }
  box.append(el)
 }
}
const player=$('player')
async function replay(id){
 if(cur.owner)throw Error('End the live class before reviewing a recording.')
 const base='/replay/'+id+'/',data=await api(base+'info')
 mute();playing=id;history=data.events
 $('replayTitle').textContent=data.title;$('jump').replaceChildren(new Option('Jump to a slide or answer',''))
 for(const e of history)$('jump').add(new Option(clock(e.at)+' · '+(e.type==='slide'?e.data.title:e.data.question),e.at))
 show('replay',true);render();player.replaceChildren();$('captions').textContent=''
 player.src=base+'audio'
 if(data.captions){
  const t=make('track');t.kind='captions';t.srclang='en';t.src=base+'vtt';t.default=true
  player.append(t);t.track.mode='hidden'
  t.track.oncuechange=()=>{$('captions').textContent=Array.from(t.track.activeCues||[]).map(c=>c.text).join(' ')}
 }
 player.load();update();await player.play()
}
function update(){
 if(!playing)return
 let last,qa=[]
 for(const e of history){if(e.at>player.currentTime)break;if(e.type==='slide')last=e.data;else qa.push(e.data)}
 if(last)draw(last);paintQA(qa)
}
player.ontimeupdate=update;player.onseeked=update
$('jump').onchange=()=>{if($('jump').value!=='')player.currentTime=Number($('jump').value)}
click('back',()=>{playing=null;player.pause();player.removeAttribute('src');player.replaceChildren();player.load();show('replay',false);render()})
api('/me').then(join).catch(e=>{if(!e.message.includes('Sign in'))notice(e.message)})
