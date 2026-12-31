import { receivePart } from "@/components/archive.server";
import { readiness, targets, type RpcName } from "./receivers.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { service } from "../../../services/content-creator-lab/education/service.mjs";

// This is the same public identity as the native Omniqora web client.
// Never substitute a service key for the browser key.
function identity() {
  const url = import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !/^https:\/\/[a-z0-9.-]+$/.test(url) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw Error("Omniqora public identity is not configured");
  }
  return { url, key };
}
export function educationIdentity() {
  const headers = {"Cache-Control":"no-store"};
  try {
    return Response.json({ ...identity(), provider:"omniqora" }, { headers });
  } catch {
    return Response.json({}, { status:503, headers });
  }
}
async function rpc(name: RpcName, args: Record<string, unknown>): Promise<unknown> {
  if (!["omni_course_v1","omni_course_space_v1","omni_delivery_v1"].includes(name)) throw Error("RPC denied");
  const {data,error} = await supabaseAdmin.rpc(name as never,args as never);
  if (error) throw error;
  return data;
}
export function educationRequest(request: Request) {
  if(new URL(request.url).searchParams.get('mode')==='private-archive'){
    return receivePart(request,supabaseAdmin.storage,r=>service(r,{identity:identity(),targets,rpc}));
  }
  return service(request,{identity:identity(),targets,rpc});
}

let snapshot: Promise<{storage:number;receivers:number}> | undefined;
let until = 0;
export async function educationHealth() {
  if(!snapshot||Date.now()>until){
    until=Date.now()+120000;
    snapshot=readiness(rpc).catch(()=>({storage:0,receivers:0}));
  }
  return Response.json({service:"Omniqora Education v1",...await snapshot},{headers:{"Cache-Control":"public, max-age=60"}});
}
