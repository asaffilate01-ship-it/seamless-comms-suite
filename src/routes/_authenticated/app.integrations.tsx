import {ApiDirectory} from "@/modules/connect/ApiDirectory";
import {WorkspaceSetup} from "@/modules/control-plane/WorkspaceSetup";
import {ConnectUsage} from "@/modules/connect/ConnectUsage";
import {connectManifest, CONNECT_PRODUCT_MANIFESTS} from "@/modules/connect/product-manifests";
import {createFileRoute} from '@tanstack/react-router';
import {useServerFn} from '@tanstack/react-start';
import {useQuery,useMutation} from '@tanstack/react-query';
import {useState} from 'react';
import {AppShell} from '@/components/app/shell';
import {useTenant} from '@/hooks/useTenant';
import catalogue from '@/modules/ecosystem/catalogue.json';
import {inspectWorkspaceLaunch,getBridgeStatus,checkConnectionReadiness} from '@/modules/ecosystem/ecosystem.functions';
import {Input} from '@/components/ui/input';
import {Button} from '@/components/ui/button';

const destinations = [
  ['/app/crm', 'CRM'],
  ['/app/campaigns', 'Campaigns'],
  ['/app/workflows', 'Automation'],
  ['/app/ai-employees', 'AI employees'],
  ['/app/connected-operations', 'Operations & Screens'],
  ['/app/dispatch', 'Dispatch'],
  ['/app/access-control', 'Access control'],
  ['/app/service-desk', 'Service desk'],
  ['/app/control-plane', 'SaaS Factory'],
  ['/landlord', 'Landlord Control Centre'],
  ['/app/tenant-factory', 'Dishbee & tenant setup'],
  ['/app/connector-hub', 'Connector health'],
  ['/app/whatsapp', 'WhatsApp numbers'],
  ['/app/inbox', 'Team inbox'],
  ['/api/education/v1', 'Education health (JSON)'],
];

const productNames = new Map(catalogue.map(p => [p.product, p.name] as const));
for (const entry of CONNECT_PRODUCT_MANIFESTS) productNames.set(entry.product, entry.name);
const coverage = Array.from(productNames, ([key, name]) => {
  const entry = connectManifest(key);
  const status = entry?.receiptOnly && entry.events.includes('connection.check') ? 'Check only' : !entry ? 'No contract' : entry.receiptOnly ? 'Receipt only' : 'Events defined';
  return { key, name, entry, status };
}).sort((a, b) => a.name.localeCompare(b.name, 'en'));

function PortfolioMessaging({ showLab }: { showLab: boolean }) {
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState('All');
  const query = term.trim().toLowerCase();
  const matches = coverage.filter(row =>
    (filter === 'All' || row.status === filter) &&
    [row.name, row.key, ...(row.entry?.events ?? [])].some(value => value.toLowerCase().includes(query))
  );
  return (
    <section className="mb-5 rounded-xl border bg-card p-4 sm:p-6" aria-labelledby="portfolio-messaging">
      <h2 className="text-lg font-semibold" id="portfolio-messaging">Portfolio &amp; messaging</h2>
      <nav aria-label="Portfolio shortcuts" className="my-3 flex flex-wrap gap-2">
        {destinations.map(([href, title]) => (
          <a key={href} href={href} className="inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-medium hover:bg-muted">{title}</a>
        ))}
        {showLab && <a href="#lab-heading" className="inline-flex min-h-11 items-center px-3 text-sm underline">Content Creator Lab</a>}
      </nav>
      <details>
        <summary className="cursor-pointer py-3 font-medium">Messaging coverage across {coverage.length} product keys</summary>
        <p className="text-sm text-muted-foreground">This list combines the deployment catalogue and Connect contracts. Check only accepts an empty connection.check receipt after authorisation. Receipt-only products cannot send messages through this integration. Check the workspace, sender and delivery history separately before enabling WhatsApp.</p>
        <div className="my-4 flex flex-wrap gap-3">
          <Input type="search" className="min-w-0 flex-1 basis-56" aria-label="Search messaging products or events" placeholder="Product, key or event" value={term} onChange={e => setTerm(e.target.value)} />
          <select aria-label="Messaging contract" className="min-h-10 max-w-full rounded-md border bg-background px-2 text-sm" value={filter} onChange={e => setFilter(e.target.value)}>
            {['All', 'Events defined', 'Receipt only', 'Check only', 'No contract'].map(label => (
              <option key={label} value={label}>{label} ({coverage.filter(row => label === 'All' || row.status === label).length})</option>
            ))}
          </select>
        </div>
        <p role="status" className="mb-2 text-sm">{matches.length ? matches.length + ' matching products' : 'No matches. Change the search or contract filter.'}</p>
        <ul className="max-h-96 divide-y overflow-y-auto">
          {matches.map(({ key, name, entry, status }) => (
            <li key={key} className="break-words py-3 text-sm">
              <div className="flex flex-wrap justify-between gap-1"><strong>{name}</strong><span>{status}</span></div>
              <code className="text-xs text-muted-foreground">{key}</code>
              {entry && <p className="mt-1 break-all">{entry.events.join(' · ')}</p>}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function EducationStatus() {
  const status = useQuery({
    queryKey: ['education-receiver-health'],
    enabled: false, retry: false,
    queryFn: async () => {
      const response = await fetch('/api/education/v1', { cache: 'no-store', signal: AbortSignal.timeout(18000) });
      if (!response.ok) throw new Error('Health unavailable');
      const data = await response.json();
      if (data?.service !== 'Omniqora Education v1' || !Number.isInteger(data.storage) ||
          !Number.isInteger(data.receivers) || data.receivers < 0 || data.storage < data.receivers)
        throw new Error('Unexpected result');
      return {storage: Number(data.storage), receivers: Number(data.receivers)};
    },
  });
  return <section aria-label="Education connections" className="mb-5 rounded-xl border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">Education connections</h2>
      <Button variant="outline" disabled={status.isFetching} onClick={() => void status.refetch()}>
        {status.isFetching ? 'Checking…' : 'Check education receivers'}
      </Button>
    </div>
    <p className="my-2 text-sm">SkillFinch · UniPathway · TrainDirekt · Aldermere · STEMCoach · Aviation · DispatchDeck · Quantminster</p>
    <p role="status" className="text-sm font-medium">{status.isFetching ? 'Checking storage and delivery endpoints…' :
      status.isError ? 'Health unavailable. Retry before releasing material.' :
      status.data ? status.data.storage + ' storage spaces · ' + status.data.receivers + ' receivers ready · checked ' +
        new Date(status.dataUpdatedAt).toLocaleTimeString() : 'No check run in this session.'}</p>
    <p className="mt-1 text-xs text-muted-foreground">Aggregate v1 results may be cached for several minutes. Confirm academic approval and the separate v2 delivery receipt before release.</p>
  </section>;
}

const checkLabels:Record<string,string>={project_active:'Project is active',ai_enabled:'AI is enabled',data_sharing_approved:'Data sharing is approved',profile_authorised:'Source role can use this specialist',model_bound:'Model is assigned to this tenant and project',provider_configuration_present:'Provider configuration is present'};
function ConnectionReadiness({tenantId,connectionId}:{tenantId:string;connectionId:string}){
 const request=useServerFn(checkConnectionReadiness);
 const check=useMutation({mutationFn:()=>request({data:{tenantId,connectionId}})});
 return <div className="mt-3">
  <Button variant="outline" size="sm" disabled={check.isPending} onClick={()=>check.mutate()}>{check.isPending?'Checking…':'Check AI draft readiness'}</Button>
  {check.isPending?<p role="status" className="mt-2 text-sm">Checking service access and configuration…</p>:check.error?<p role="alert" className="mt-2 text-sm">{check.error.message}</p>:check.data&&<div aria-live="polite" className="mt-3 text-sm">
   <p className="font-medium">{check.data.readyForTest?'Ready for a controlled test':'Setup needs attention'}</p>
   <ul className="my-2 space-y-1">{check.data.checks.map(c=><li key={c.code}>{c.passed?'Passed':'Action needed'} — {checkLabels[c.code]}</li>)}</ul>
   <p className="text-xs text-muted-foreground">Checked {new Date(check.data.checkedAt).toLocaleString()}. Provider authentication, source delivery and model output have not been live-tested. No customer records were sent and no AI call was made.</p>
  </div>}
 </div>;
}

export const Route=createFileRoute('/_authenticated/app/integrations')({component:Integrations,
  head:()=>({meta:[{title:'Product connections — Omniqora'},{name:'robots',content:'noindex'}]})});
function Integrations(){
 const {tenantId,loading,error,role,name}=useTenant();
 const [search,setSearch]=useState('');
 const [sourceStatus,setSourceStatus]=useState('all');
 const request=useServerFn(getBridgeStatus);
 // Presentation gate only. The server independently verifies tenant membership and role.
 const canInspect=!loading&&!error&&!!tenantId&&(role==='owner'||role==='admin');
 const labUrl=(import.meta.env.VITE_OMNIQORA_CONTENT_LAB ?? 'https://omniqora-content-creator-lab.onrender.com').replace(/\/$/,'');
 const connections=useQuery({
  queryKey:['bridges',tenantId,role],enabled:canInspect,
  queryFn:()=>request({data:{tenantId:tenantId!}}),retry:false,
 });
 const rows=canInspect&&!connections.isError?connections.data:undefined;
 const configured=rows?.filter(c=>c.status==='configured—not live-verified').length;
 const needsSetup=rows?.filter(c=>c.status!=='configured—not live-verified').length;
 const sourceStatuses=[...new Set(catalogue.map(p=>p.status))].sort();
 const term=search.trim().toLowerCase();
 const products=catalogue.filter(p=>(sourceStatus==='all'||p.status===sourceStatus)&&
  (p.name+' '+p.product+' '+p.profile).toLowerCase().includes(term));
 const clearFilters=()=>{setSearch('');setSourceStatus('all');};
 return <AppShell title="Product connections" subtitle="Manage source-specific access, configuration and readiness across your SaaS portfolio.">
  {canInspect && <PortfolioMessaging showLab={/^https:\/\/[a-z0-9.-]+$/i.test(labUrl)} />}
  {tenantId && canInspect && <LaunchCheck key={"launch-"+tenantId} tenantId={tenantId}/>}
  {tenantId && canInspect && <WorkspaceSetup key={tenantId} tenantId={tenantId}/>}
  {canInspect && <EducationStatus />}
  {canInspect && <ApiDirectory key={tenantId}/>}
  {canInspect && /^https:\/\/[a-z0-9.-]+$/i.test(labUrl) && (
   <section className="mb-5 rounded-xl border bg-card p-4" aria-labelledby="lab-heading">
    <h2 id="lab-heading" className="text-lg font-semibold">Content Creator Lab</h2>
    <p className="my-2 text-sm text-muted-foreground">Prepare lessons and teaching materials. Project Compass verifies your identity and institution access separately.</p>
    <a href={labUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium underline">Open Content Creator Lab ↗</a>
   </section>
  )}

  {tenantId && canInspect && connections.isSuccess && <ConnectUsage tenantId={tenantId}/>}
  <section className="mb-8 overflow-hidden rounded-2xl border bg-card shadow-sm" aria-labelledby="workspace-connections-heading">
   <div className="flex flex-wrap items-start justify-between gap-3 border-b p-4 sm:p-6">
    <div className="min-w-0">
     <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Workspace connections</p>
     <h2 id="workspace-connections-heading" className="mt-1 break-words text-xl font-semibold">{name||'This workspace'}</h2>
     <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Product bridges return private drafts and observations for review in the source app. Access to one product never grants access to another tenant. Configuration and provider verification are separate.</p>
    </div>
    {canInspect&&<Button variant="outline" size="sm" disabled={connections.isFetching} onClick={()=>void connections.refetch()}>{connections.isFetching?'Refreshing…':'Refresh connections'}</Button>}
   </div>
   <div className="p-4 sm:p-6">
    {loading?<p role="status" className="text-sm text-muted-foreground">Loading workspace…</p>
     :error?<p role="alert" className="text-sm">Workspace could not be loaded. Reopen this page to retry.</p>
     :!tenantId?<p role="status" className="text-sm">No workspace is available. Ask your workspace administrator to confirm your membership.</p>
     :!canInspect?<p role="status" className="rounded-lg bg-muted p-4 text-sm">Only workspace owners and administrators can inspect private connection configuration. You can browse the source registry below.</p>
     :connections.isPending?<p role="status" className="text-sm text-muted-foreground">Checking connections…</p>
     :connections.isError?<div role="alert" className="rounded-lg border border-destructive/30 p-4 text-sm"><p className="font-medium">Connection configuration could not be loaded.</p><p className="mt-1 text-muted-foreground">Check your workspace access or refresh the list. A failed check is not evidence that a connection is missing.</p></div>
     :rows&&<>
      <dl className="mb-5 grid grid-cols-1 gap-3 min-[400px]:grid-cols-3">
       <div className="rounded-xl border bg-background p-4"><dt className="text-sm text-muted-foreground">Workspace bindings</dt><dd className="mt-2 text-2xl font-semibold tabular-nums">{rows.length}</dd></div>
       <div className="rounded-xl border bg-background p-4"><dt className="text-sm text-muted-foreground">Configured, not live-verified</dt><dd className="mt-2 text-2xl font-semibold tabular-nums">{configured}</dd></div>
       <div className="rounded-xl border bg-background p-4"><dt className="text-sm text-muted-foreground">Needs setup or disabled</dt><dd className="mt-2 text-2xl font-semibold tabular-nums">{needsSetup}</dd></div>
      </dl>
      {connections.isFetching&&<p role="status" className="mb-3 text-xs text-muted-foreground">Refreshing recorded configuration…</p>}
      {rows.length?<ul className="space-y-3">{rows.map(c=><li key={`${tenantId}:${c.id}:${c.status}`} className="rounded-xl border bg-background p-4">
       <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="min-w-0 break-words font-semibold">{c.product}</h3><span className="rounded-md border px-2 py-1 text-xs font-medium">{c.status.replaceAll('-',' ')}</span></div>
       <p className="mt-1 break-all text-xs text-muted-foreground">Connection: {c.id}</p>
       <p className="mt-2 break-words text-sm text-muted-foreground">Source workspace: {c.externalTenant}</p>
       <p className="mt-1 break-words text-xs text-muted-foreground">Contracts: {c.contracts.join(', ')}</p>
       {c.status==='configured—not live-verified'?<ConnectionReadiness tenantId={tenantId} connectionId={c.id}/>:<p className="mt-3 text-sm text-muted-foreground">Resolve the configuration status before checking AI draft readiness.</p>}
      </li>)}</ul>:<p className="rounded-lg bg-muted p-4 text-sm">No product connections have been configured for this workspace. Your administrator can arrange a connection using the product, source workspace and permitted records.</p>}
     </>}
   </div>
  </section>
  <section aria-labelledby="deployment-registry-heading">
   <div className="mb-4">
    <h2 id="deployment-registry-heading" className="text-xl font-semibold">Product and tenant deployment registry</h2>
    <p className="mt-1 text-sm text-muted-foreground">{catalogue.length} source deployment records. These are not counts of active customers or live connections.</p>
   </div>
   <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3 sm:p-4">
    <label className="min-w-0 flex-1 basis-48 text-sm font-medium">Find a product
     <Input aria-label="Search products" placeholder="Product or industry" value={search} onChange={e=>setSearch(e.target.value)} className="mt-1.5"/>
    </label>
    <label className="min-w-0 flex-1 basis-48 text-sm font-medium">Source status
     <select value={sourceStatus} onChange={e=>setSourceStatus(e.target.value)} className="mt-1.5 h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <option value="all">All source statuses</option>{sourceStatuses.map(status=><option key={status} value={status}>{status.replaceAll('-',' ')}</option>)}
     </select>
    </label>
    <Button variant="outline" type="button" onClick={clearFilters} disabled={!search&&sourceStatus==='all'}>Clear filters</Button>
   </div>
   <p aria-live="polite" className="mb-3 text-sm text-muted-foreground">Showing {products.length} of {catalogue.length} deployment records</p>
   <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{products.map(p=><article key={p.id} className="min-w-0 rounded-xl border bg-card p-4 sm:p-5"><h3 className="break-words font-semibold">{p.name}</h3><p className="my-2 break-words text-xs font-medium text-muted-foreground">Source: {p.status.replaceAll('-',' ')}</p><p className="break-words text-sm leading-relaxed text-muted-foreground">{p.boundary}</p><p className="mt-3 text-xs font-medium">{connectManifest(p.product) ? connectManifest(p.product)?.receiptOnly ? "Receipt only · messaging disabled" : `${connectManifest(p.product)?.events.length} Connect event types defined · activation unverified` : "No dedicated messaging contract"}</p></article>)}</div>
   {!products.length&&<div className="rounded-xl border bg-card p-6 text-center"><p className="font-medium">No matching deployment records.</p><p className="mt-1 text-sm text-muted-foreground">Try another product or status.</p><Button variant="outline" className="mt-3" onClick={clearFilters}>Reset search</Button></div>}
  </section>
 </AppShell>;
}

function LaunchCheck({tenantId}:{tenantId:string}){
  const inspect=useServerFn(inspectWorkspaceLaunch);
  const check=useMutation({mutationFn:()=>inspect({data:{tenantId}}),retry:false});
  const result=check.isSuccess ? check.data : undefined;
  const labels=['Connected products with a verification date','Provider bindings','Configured WhatsApp numbers','Services with billing references','Payment requests marked paid','Recorded usage events'];
  return <section aria-labelledby="launch-check" className="mb-5 rounded-xl border bg-card p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="launch-check" className="text-lg font-semibold">Workspace launch checks</h2>
      <Button type="button" disabled={check.isPending} onClick={()=>check.mutate()}>{check.isPending?'Checking…':'Check this workspace'}</Button>
    </div>
    <p className="my-2 text-sm text-muted-foreground">Read existing records without contacting providers, sending messages or taking payments.</p>
    <div role="status">
      {check.isError && <p>Check unavailable. Confirm your workspace access and try again.</p>}
      {result && <>
        <p className="text-sm">Checked {new Date(result.checkedAt).toLocaleString()} · {result.mfa?'Two-step verification confirmed for this session':<a href="/app/settings" className="underline">Verify your authenticator</a>}</p>
        <dl className="my-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {labels.map((label,i)=><div key={label} className="rounded-lg border bg-background p-3">
            <dt className="text-sm">{label}</dt>
            <dd className="mt-1 text-lg font-semibold">{result.counts[i]??'Unavailable'}</dd>
          </div>)}
        </dl>
        <p className="text-sm">Counts include historical records. Confirm current product access, message delivery and payment settlement separately.</p>
      </>}
    </div>
    <nav aria-label="Launch setup" className="mt-3 flex flex-wrap gap-x-5 text-sm underline">
      <a className="py-3" href="/app/tenant-factory">Manage product assignments</a>
      <a className="py-3" href="/app/whatsapp">Verify WhatsApp numbers</a>
    </nav>
  </section>;
}
