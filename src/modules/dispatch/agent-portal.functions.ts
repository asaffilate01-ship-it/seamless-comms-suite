/* eslint-disable @typescript-eslint/no-explicit-any -- data shapes are owned by versioned Fleetora migrations. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireService, requireAdminRole } from "@/modules/platform/access";

const uuid = z.string().uuid();
async function field(context:{supabase:any;userId:string},data:{tenantId:string},action:string){
 const {tenantId,...input}=data;
 const {data:result,error}=await context.supabase.rpc("field_desk",{_tenant:tenantId,_action:action,_input:input});
 if(error||!result)throw new Error("The field action was not accepted. Refresh to check the latest assignment.");
 return result;
}
const scope = z.object({tenantId:uuid}).strict();
const jobScope = scope.extend({jobId:uuid});

export const listMyAgentJobs = createServerFn({method:"POST"})
.middleware([requireSupabaseAuth])
.inputValidator((input:unknown)=>scope.parse(input))
.handler(async({context,data})=>{
  await requireService(context,data.tenantId,"omniqora.agent");
  return field(context,data,"mine");
});

export const progressAgentJob = createServerFn({method:"POST"})
.middleware([requireSupabaseAuth])
.inputValidator((input:unknown)=>jobScope.extend({
  expectedActor:uuid.optional(),
  status:z.enum(["accepted","en_route","arrived","in_progress","collected",
    "en_route_dropoff","arrived_dropoff","completed","failed"])
}).parse(input))
.handler(async({context,data})=>{
  await requireService(context,data.tenantId,"omniqora.agent");
  const {expectedActor,...input}=data;
  if(expectedActor && context.userId!==expectedActor)throw new Error("Driver account changed. Refresh the assignment.");
  return field(context,input,"progress");
});

export const shareAgentLocation = createServerFn({method:"POST"})
.middleware([requireSupabaseAuth])
.inputValidator((input:unknown)=>jobScope.extend({
  latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),
  accuracy:z.number().min(0).max(100000).nullish(),
  observedAt:z.string().datetime()
}).parse(input))
.handler(async({context,data})=>{
  await requireService(context,data.tenantId,"omniqora.agent");
  return field(context,data,"position");
});

export const attestAgentDelivery = createServerFn({method:"POST"})
.middleware([requireSupabaseAuth])
.inputValidator((input:unknown)=>jobScope.extend({
  recipient:z.string().trim().min(2).max(160),note:z.string().max(1000).nullish()
}).parse(input))
.handler(async({context,data})=>{
  await requireService(context,data.tenantId,"omniqora.agent");
  return field(context,data,"attest");
});

export const linkAgentToUser = createServerFn({method:"POST"})
.middleware([requireSupabaseAuth])
.inputValidator((input:unknown)=>scope.extend({agentId:uuid,userId:uuid}).parse(input))
.handler(async({context,data})=>{
  const access=await requireService(context,data.tenantId,"omniqora.dispatch");
  requireAdminRole(access.role);
  return field(context,data,"bind");
});
