import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const count = z.number().int().nonnegative();
const report = z.object({
  providers: count, workflows: count, pipelines: count, reception: count,
  agents: count, bi: count, issues: count, checked: z.string(),
  products: z.array(z.object({
    name: z.string(), key: z.string(), catalogue: z.string(), assignment: z.string(),
    required: count, missing: count, verified: z.boolean(), channels: count,
    units: count, review: z.string().nullable()
  }))
});
// Caller JWT only. Both functions re-check workspace role in PostgreSQL.
// Narrow adapter until the hosted migration regenerates the client types.
type FactoryRpc = (name: "factory_workspace_summary" | "factory_request_review",
  args: {p_tenant:string; p_product?:string}) => PromiseLike<{data:unknown;error:unknown}>;
const call: FactoryRpc = (name,args) => (supabase.rpc as unknown as FactoryRpc)(name,args);
const pilots = new Set(["dishbee","mealdeck","unipathway","eventplanr","kindelo","all-road-aid","haccora","formationgenie","lawquo"]);
export function WorkspaceSetup({tenantId}:{tenantId:string}) {
  const cache = useQueryClient();
  const [search,setSearch] = useState("");
  const [filter,setFilter] = useState("pilots");
  const [confirm,setConfirm] = useState("");
  const queryKey=["factory-summary",tenantId];
  const state=useQuery({queryKey, retry:false, gcTime:0, queryFn:async()=>{
    const result=await call("factory_workspace_summary",{p_tenant:tenantId});
    if(result.error) throw new Error("Unavailable");
    return report.parse(result.data);
  }});
  const request=useMutation({retry:false, mutationFn:async(product:string)=>{
    const result=await call("factory_request_review",{p_tenant:tenantId,p_product:product});
    if(result.error) throw new Error("Review unavailable");
    return z.string().uuid().parse(result.data);
  },onSuccess:async()=>{setConfirm("");await cache.invalidateQueries({queryKey});}});
  const data=state.data;
  if(state.isError) return <div role="alert" className="mb-6 rounded-xl border p-4">Setup records unavailable. Check administrator access and the Factory upgrade. <Button variant="outline" onClick={()=>void state.refetch()}>Retry</Button></div>;
  if(!data) return <p role="status">Loading product assignments…</p>;
  const items=data.products.filter(p=>(filter==="all"|| (filter==="pilots"?pilots.has(p.key):filter==="missing"?p.missing>0:filter==="unverified"?!p.verified:filter==="numbers"?p.channels===0:!!p.review))
    && (p.name+" "+p.key).toLowerCase().includes(search.trim().toLowerCase()));
  const metrics=[
    ["Verified provider records",data.providers],["CRM pipelines",data.pipelines],
    ["Active workflows",data.workflows],["Enabled Twilio channels",data.reception],
    ["Approved AI profiles",data.agents],["Your Power BI sessions",data.bi],
    ["Provisioning issues",data.issues]
  ] as const;
  return <section className="mb-6 min-w-0 rounded-2xl border bg-card p-4 sm:p-6" aria-labelledby="setup-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="setup-heading" className="text-xl font-semibold">Workspace setup</h2>
      <p className="text-sm text-muted-foreground">Records checked {new Date(data.checked).toLocaleString()}. Live delivery needs a separate test.</p></div>
      <Button variant="outline" disabled={state.isFetching} onClick={()=>void state.refetch()}>Refresh setup</Button>
    </div>
    <dl className="my-5 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 lg:grid-cols-4">
      {metrics.map(([label,value])=><div key={label} className="rounded-lg bg-muted/50 p-3"><dt className="text-sm">{label}</dt><dd className="text-xl font-semibold tabular-nums">{value}</dd></div>)}
    </dl>
    <div className="flex flex-wrap gap-2">
      <Input aria-label="Find a product" placeholder="Find a product" className="min-w-0 sm:max-w-xs" value={search} onChange={e=>{setConfirm("");setSearch(e.target.value)}}/>
      <select aria-label="Show products" className="min-h-10 max-w-full rounded-md border bg-background px-3" value={filter} onChange={e=>{setConfirm("");setFilter(e.target.value)}}>
        <option value="pilots">Pilot projects</option><option value="all">All visible products</option><option value="missing">Missing required services</option><option value="unverified">Unverified connections</option><option value="numbers">No WhatsApp number</option><option value="reviews">Requested reviews</option>
      </select>
    </div>
    <p className="my-3 text-sm text-muted-foreground">A review creates one internal case. It does not connect a provider, activate a product or authorise charges.</p>
    <Link className="underline" to="/app/service-desk">Open Service Desk</Link>
    {request.isSuccess&&<p role="status" className="break-all">Review recorded · {request.data}</p>}
    {request.isError&&<p role="alert">Could not confirm this review. Refresh setup before retrying.</p>}
    <p role="status" className="mt-4 text-sm">{items.length ? items.length+" products shown":"No matching products. Change the search or filter."}</p>
    <ul className="divide-y">{items.map(p=><li key={p.key} className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="min-w-0 break-words">
        <h3 className="font-semibold">{p.name} <span className="text-sm font-normal">· {p.assignment}{p.catalogue==="internal"?" · internal":""}</span></h3>
        <p className="text-sm">{p.verified?"Connection verification recorded":"Connection unverified"} · {p.channels} configured WhatsApp numbers</p>
        <p className="text-sm text-muted-foreground">{p.missing} of {p.required} required services missing · {p.units} usage events in 30 days</p>
        <div className="mt-1 flex flex-wrap gap-x-4 text-sm">
          <Link className="inline-flex min-h-11 items-center underline" to="/app/tenant-factory">Tenant setup</Link>
          <Link className="inline-flex min-h-11 items-center underline" to="/app/connector-hub">Provider checks</Link>
          <Link className="inline-flex min-h-11 items-center underline" to="/app/whatsapp">WhatsApp numbers</Link>
        </div>
      </div>
      {p.review?<span className="rounded-md bg-muted p-2 text-sm">Review · {p.review}</span>
       :confirm===p.key?<div className="flex flex-wrap gap-2">
       <Button disabled={request.isPending} onClick={()=>request.mutate(p.key)}>Confirm review</Button>
       <Button disabled={request.isPending} variant="outline" onClick={()=>setConfirm("")}>Cancel</Button></div>
       :<Button variant="outline" aria-label={"Request review for "+p.name} disabled={request.isPending} onClick={()=>{request.reset();setConfirm(p.key)}}>Request review</Button>}
    </li>)}</ul>
  </section>;
}
