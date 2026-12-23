import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { service } from "../../../services/content-creator-lab/education/service.mjs";

// Pinned public project endpoints and public SDK keys. Delivery credentials remain in the private database.
const compass = {"url":"https://c--b95f20f4-4859-4f89-b132-d763e753230d-prod.lovable.cloud","key":"sb_publishable_ySgOA4AccDX5RuXJYNUeMQ_uHVWOVa6"};
const targets = {
  "aviation": {"url":"https://c--6d705d91-b145-4fd0-b68f-76f50e612d4c-prod.lovable.cloud","key":"sb_publishable_nVi9Udq6MONpTpnUWzO6MA_m-V9mMrU"},
  "skillfinch": {
    "url": "https://c--fa143d81-fc6c-46c5-aa54-353c9268116f-prod.lovable.cloud",
    "key": "sb_publishable_4h1E7rqE5n_4Ha8HfJUHvA_zjii0mRr"
  },
  "stemcoach": {
    "url": "https://wnxnxsiojomcuxpriozt.supabase.co",
    "key": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndueG54c2lvam9tY3V4cHJpb3p0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM1NzkyNjUsImV4cCI6MjA4OTE1NTI2NX0.x7ybruRBVyCGyuUQWwL1l_-BsN9Yz7d8tmQIOmzYVSs"
  },
  "aldermere": {
    "url": "https://c--ec8396a3-3cb6-4d2b-8815-d78045b40ea8-prod.lovable.cloud",
    "key": "sb_publishable_07_OTFBD3qfxABgqAdG9aA_Rg8DvxLF"
  },
  "dispatchdeck": {
    "url": "https://c--6d705d91-b145-4fd0-b68f-76f50e612d4c-prod.lovable.cloud",
    "key": "sb_publishable_nVi9Udq6MONpTpnUWzO6MA_m-V9mMrU"
  },
  "traindirekt": {
    "url": "https://vcalnbkpdfziqaumjbmk.supabase.co",
    "key": "sb_publishable_sev4WQrXkI5vyEGLzEYOjA_x5kBppjT"
  },
  "quantminster": {
    "url": "https://uvseiopnzaihcdzzeduh.supabase.co",
    "key": "sb_publishable_dGe4ulwAcTi4Vo3gO9ROIg_y5vPd3kl"
  },
  "unipathway": {
    "url": "https://sthrhcmjypwuorlbscfw.supabase.co",
    "key": "sb_publishable_k-n0rW-y7RY0UFflB7uZBw_RFJWYwtj"
  }
};
type RpcName = "omni_course_v1" | "omni_course_space_v1" | "omni_delivery_v1";
async function rpc(name: RpcName, args: Record<string, unknown>): Promise<unknown> {
  if (!["omni_course_v1","omni_course_space_v1","omni_delivery_v1"].includes(name)) throw Error("RPC denied");
  const {data,error} = await supabaseAdmin.rpc(name as never,args as never);
  if (error) throw error;
  return data;
}
export function educationRequest(request: Request) {
  return service(request,{compass,targets,rpc});
}

let snapshot: Promise<{storage:number;receivers:number}> | undefined;
let until = 0;
async function readiness() {
  const status = await Promise.all(Object.keys(targets).map(async institution=>{
    const space = await rpc("omni_course_space_v1",{p_institution:institution});
    if(typeof space!=="string")return 0;
    const target=(targets as Record<string,{url:string;key:string}>)[institution];
    if(!target)return 1;
    const binding=await rpc("omni_delivery_v1",{p_space:space});
    if(!binding || typeof binding!=="object" || Array.isArray(binding) ||
       !("institution" in binding) || !("token" in binding) || binding.institution!==institution || typeof binding.token!=="string")return 1;
    try {
      const result=await fetch(target.url+"/rest/v1/rpc/"+(institution==="aviation"?"oq_aviation_stage_v1":"oq_stage_v1"),{
        method:"POST",redirect:"error",signal:AbortSignal.timeout(7000),
        headers:{apikey:target.key,"x-oq-delivery":binding.token,"content-type":"application/json"},
        body:JSON.stringify({p_event:{probe:true,institution}})
      });
      const probe= result.ok ? await result.json() as {ready?:boolean;institution?:string}:null;
      return probe?.ready===true && probe.institution===institution?2:1;
    }catch{return 1}
  }));
  return {storage:status.filter(Boolean).length,receivers:status.filter(s=>s===2).length};
}
export async function educationHealth() {
  if(!snapshot||Date.now()>until){
    until=Date.now()+120000;
    snapshot=readiness().catch(()=>({storage:0,receivers:0}));
  }
  return Response.json({service:"Omniqora Education v1",...await snapshot},{headers:{"Cache-Control":"public, max-age=60"}});
}
