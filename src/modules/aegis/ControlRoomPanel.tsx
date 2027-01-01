import {VardelyxPanel} from './VardelyxPanel';
import {SourceRecordDialog} from './SourceRecordDialog';
import type {QueueItem} from './control-room';
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {Card,CardContent} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {getAegisControlRoom} from './control-room.functions';
const labels:Record<string,string>={incident:'Incidents',corrective:'Remediation',handover:'Handovers',report:'Report reviews',instructions:'Instructions'};
export function ControlRoomPanel({tenantId}:{tenantId:string}){
 const [selected,setSelected]=useState<QueueItem|null>(null);
 const read=useServerFn(getAegisControlRoom),[filter,setFilter]=useState('all'),[mine,setMine]=useState(false),[search,setSearch]=useState('');
 const q=useQuery({queryKey:['aegis-control-room',tenantId],queryFn:()=>read({data:{tenantId}}),enabled:!!tenantId,retry:false});
 const items=q.data?.items??[],visible=items.filter(i=>(filter==='all'||i.kind===filter)&&(!mine||i.mine)&&`${i.title} ${i.sourceRef} ${i.status}`.toLowerCase().includes(search.toLowerCase()));
 const limited=q.data?.truncated.filter(t=>t.limited)??[];
 return <><VardelyxPanel tenantId={tenantId}/><Card className="my-6 border-slate-300"><CardContent className="p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><Badge variant="outline">Control room · recorded operations</Badge><h3 className="mt-3 text-2xl font-semibold">Your operational attention queue</h3><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Open work across authorised sites. Ranked by recorded remediation priority and due date, then incident and review queues. This ordering is not emergency triage or an AI assessment.</p></div><Button variant="outline" disabled={!tenantId||q.isFetching} onClick={()=>q.refetch()}>{q.isFetching?'Refreshing…':'Refresh sources'}</Button></div>
 {q.error?<p role="alert" className="my-4">{q.error.message} — source counts are unavailable.</p>:q.isPending?<p className="my-4">Loading authorised source records…</p>:<><div className="my-5 grid grid-cols-2 gap-3 lg:grid-cols-5">{Object.entries(labels).map(([kind,label])=><button key={kind} type="button" onClick={()=>setFilter(filter===kind?'all':kind)} aria-pressed={filter===kind} className={`rounded-lg border p-4 text-left transition-colors hover:bg-muted ${filter===kind?'border-primary bg-muted':''}`}><span className="block text-xs text-muted-foreground">{label}</span><span className="mt-2 block text-2xl font-semibold">{items.filter(i=>i.kind===kind).length}{q.data?.truncated.find(t=>t.kind===kind)?.limited?'+':''}</span></button>)}</div>
 <div className="mb-4 flex flex-wrap items-center gap-3"><input aria-label="Search operational queue" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a title or source reference" className="min-w-0 flex-1 rounded border bg-background p-2 sm:min-w-64"/><Button variant={mine?'default':'outline'} onClick={()=>setMine(!mine)} aria-pressed={mine}>My assigned work & receipts</Button>{filter!=='all'&&<Button variant="ghost" onClick={()=>setFilter('all')}>Clear category</Button>}</div>
 <p className="mb-3 text-xs text-muted-foreground">Sampled {q.data?.sampledAt} · Up to 100 open records per category. Counts describe this window. Source reads are separate snapshots; refresh after changes. Due dates use UTC.</p>{limited.length>0&&<p role="status" className="mb-3 text-sm">More records exist in: {limited.map(t=>labels[t.kind]).join(', ')}. Open the source workspace for further review.</p>}
 <div className="max-h-[34rem] space-y-2 overflow-auto">{visible.map(i=><article key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge variant={i.overdue?'destructive':'outline'}>{i.overdue?'Overdue':labels[i.kind]}</Badge><span className="text-xs text-muted-foreground">{i.status.replaceAll('_',' ')}{i.dueOn?' · Due '+i.dueOn:''}</span></div><h4 className="mt-2 break-words font-medium">{i.title}</h4><p className="mt-1 break-all text-xs text-muted-foreground">Source {i.sourceRef}</p></div><Button id={'aegis-inspect-'+i.id} variant="outline" size="sm" onClick={()=>setSelected(i)}>Inspect source</Button></article>)}</div>{visible.length===0&&<p className="rounded-lg border p-5 text-sm">No matching work in the loaded window. This does not confirm that a site is safe or all work is complete.</p>}
 </>}
 {selected&&<SourceRecordDialog key={tenantId+':'+selected.id} tenantId={tenantId} item={selected} onClose={()=>setSelected(null)}/>}
 </CardContent></Card></>;
}
