// Pinned public SDK settings only. Delivery credentials stay in the database.
export const targets = {
  "lessonahead": {"url":"https://c--eb038e7c-5d1c-436f-b909-61c923017843-prod.lovable.cloud","key":"sb_publishable_M8ZCgBCJN2hfAmAe7vQtww_Dk4Y5SlJ"},
  "ilmvero": {"url":"https://cubarkpgnwdqegwqhlzd.supabase.co","key":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN1YmFya3BnbndkcWVnd3FobHpkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE2MTgzNTYsImV4cCI6MjA4NzE5NDM1Nn0.VW2bqw0HJL_9SQd8Cs2aT15g0hA7DPEbLFH_fVF_dC8"},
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
export type RpcName = "omni_course_v1" | "omni_course_space_v1" | "omni_delivery_v1";
export async function readiness(rpc:(name: RpcName,args: Record<string,unknown>)=>Promise<unknown>, fetch: typeof globalThis.fetch = globalThis.fetch) {
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const status = await Promise.all(Object.keys(targets).map(async institution=>{
    let stored = false;
    try {
      const space = await rpc("omni_course_space_v1",{p_institution:institution}).catch(()=>null);
      if(typeof space!=="string" || !uuid.test(space))return 0;
      stored = true;
      const target=(targets as Record<string,{url:string;key:string}>)[institution];
      if(!target)return 1;
      const binding=await rpc("omni_delivery_v1",{p_space:space});
      if(!binding || typeof binding!=="object" || Array.isArray(binding) ||
         !("institution" in binding) || !("token" in binding) || binding.institution!==institution || typeof binding.token!=="string" ||
         !/^[0-9a-f]{64}$/.test(binding.token) || !("subject" in binding) ||
         typeof binding.subject!=="string" || !uuid.test(binding.subject))return 1;
      const result=await fetch(target.url+"/rest/v1/rpc/"+(institution==="aviation"?"oq_aviation_stage_v1":"oq_stage_v1"),{
        method:"POST",redirect:"error",signal:AbortSignal.timeout(7000),
        headers:{apikey:target.key,"x-oq-delivery":binding.token,"content-type":"application/json"},
        body:JSON.stringify({p_event:{probe:true,institution}})
      });
      const probe= result.ok ? await result.json() as {ready?:boolean;institution?:string}:null;
      return probe?.ready===true && probe.institution===institution?2:1;
    }catch{return stored ? 1 : 0}
  }));
  return {storage:status.filter(Boolean).length,receivers:status.filter(s=>s===2).length};
}
