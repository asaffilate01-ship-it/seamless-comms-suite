import { readiness, targets, type RpcName } from "./receivers.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { service } from "../../../services/content-creator-lab/education/service.mjs";

// Pinned public project endpoints and public SDK keys. Delivery credentials remain in the private database.
const compass = {"url":"https://c--b95f20f4-4859-4f89-b132-d763e753230d-prod.lovable.cloud","key":"sb_publishable_ySgOA4AccDX5RuXJYNUeMQ_uHVWOVa6"};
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
export async function educationHealth() {
  if(!snapshot||Date.now()>until){
    until=Date.now()+120000;
    snapshot=readiness(rpc).catch(()=>({storage:0,receivers:0}));
  }
  return Response.json({service:"Omniqora Education v1",...await snapshot},{headers:{"Cache-Control":"public, max-age=60"}});
}
