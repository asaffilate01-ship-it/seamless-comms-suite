import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export const checkConnectionReadiness = createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({tenantId:z.string().uuid(),connectionId:z.string().min(1).max(100)}).strict())
  .handler(async({context,data})=>{
    const requireAdmin = async()=>{
      const {data:member,error}=await context.supabase.from('tenant_members').select('role')
        .eq('tenant_id',data.tenantId).eq('user_id',context.userId).maybeSingle();
      if(error||!member||!['owner','admin'].includes(member.role))throw new Error('Workspace administrator access is required');
    };
    await requireAdmin();
    const {readBindings,BridgeError}=await import('./bridge-core');
    const {checkBridgeReadiness}=await import('./bridge.server');
    const {TransformationError}=await import('../transformation/transformation.server');
    const binding=readBindings().find(b=>b.id===data.connectionId&&b.tenant===data.tenantId);
    if(!binding)throw new Error('Connection not found in this workspace');
    try {
      const result=await checkBridgeReadiness(binding);
      await requireAdmin();
      return result;
    } catch(error) {
      if(error instanceof BridgeError)throw new Error(error.message);
      if(error instanceof TransformationError && [403,404].includes(error.status))throw new Error('The source principal cannot access the assigned Business360 project');
      throw new Error('Readiness could not be verified. Check service availability, signing configuration and database migrations.');
    }
  });

export const getBridgeStatus = createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({tenantId:z.string().uuid()}))
  .handler(async({context,data})=>{
    const {data:member,error}=await context.supabase.from('tenant_members').select('role')
      .eq('tenant_id',data.tenantId).eq('user_id',context.userId).maybeSingle();
    if(error||!member||!['owner','admin'].includes(member.role))throw new Error('Workspace administrator access is required to view connection configuration');
    const {readBindings,available}=await import('./bridge-core');
    const {business360Entitled}=await import('../transformation/entitlement.server');
    const entitled=await business360Entitled(context.supabase,data.tenantId);
    return readBindings().filter(b=>b.tenant===data.tenantId).map(b=>({id:b.id,product:b.product,
      externalTenant:b.externalTenant,project:b.project,contracts:b.contracts,
      status:!b.enabled?'disabled':Date.parse(b.expiresAt)<=Date.now()?'expired':!available(b)?'credential-required':!entitled?'entitlement-required':'configured—not live-verified'}));
  });

export const getConnectUsage = createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({tenantId:z.string().uuid()}).strict())
  .handler(async({context,data})=>{
    const {data: rows,error} = await (context.supabase as any).rpc('connect_usage',{p_tenant:data.tenantId});
    if(error) throw new Error('Messaging activity unavailable. Check administrator access and migrations.');
    return z.array(z.object({
      product:z.string(),scope:z.string().nullable(),source:z.string(),activity:z.string(),
      state:z.string().nullable(),units:z.coerce.number().int().nonnegative(),oldest:z.string()
    })).parse(rows);
  });

export const inspectWorkspaceLaunch = createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({tenantId:z.string().uuid()}).strict())
  .handler(async ({context,data})=>{
    const db=context.supabase;
    const requireManager=async()=>{
      const {data:member,error}=await db.from("tenant_members").select("role")
        .eq("tenant_id",data.tenantId).eq("user_id",context.userId).maybeSingle();
      if(error || !member || !["owner","admin"].includes(member.role)) throw new Error("Workspace administrator required");
    };
    await requireManager();
    const options={head:true,count:"exact" as const};
    const results=await Promise.all([
      db.from("product_connections").select("id",options).eq("tenant_id",data.tenantId).eq("status","connected").not("last_verified_at","is",null),
      db.from("provider_bindings").select("id",options).eq("tenant_id",data.tenantId),
      (db as any).from("whatsapp_channels").select("id",options).eq("tenant_id",data.tenantId).eq("status","configured"),
      db.from("tenant_services").select("billing_reference",options).eq("tenant_id",data.tenantId).not("billing_reference","is",null).neq("billing_reference",""),
      db.from("order_payment_requests").select("paid_at",options).eq("tenant_id",data.tenantId).not("paid_at","is",null),
      db.from("usage_events").select("id",options).eq("tenant_id",data.tenantId),
    ]);
    await requireManager();
    const counts=results.map(({error,count}):number|null=>error || !Number.isSafeInteger(count) || count<0 ? null : count);
    return {counts,mfa:context.claims.aal==="aal2",checkedAt:new Date().toISOString()};
  });
