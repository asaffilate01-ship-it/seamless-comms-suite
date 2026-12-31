import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function Authenticator() {
  const [user,setUser]=useState("");
  useEffect(()=>{
    const {data}=supabase.auth.onAuthStateChange((_event,session)=>setUser(session?.user.id??""));
    return ()=>data.subscription.unsubscribe();
  },[]);
  return user?<Factor key={user} user={user}/>:null;
}
function Factor({user}:{user:string}) {
  const [factor,setFactor]=useState("");
  const [qr,setQr]=useState("");
  const [code,setCode]=useState("");
  const [verified,setVerified]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [open,setOpen]=useState(false);
  async function run(action:"check"|"enrol"|"verify"|"cancel") {
    if(busy) return;
    setBusy(true);setError("");
    try {
      const auth=supabase.auth;
      const identity=await auth.getUser();
      if(identity.error||identity.data.user?.id!==user) throw Error();
      if(action==="enrol"){
        const r=await auth.mfa.enroll({factorType:"totp",issuer:"Omniqora",friendlyName:"Omniqora "+crypto.randomUUID().slice(0,8)});
        if(r.error) throw Error();
        setQr(r.data.totp.qr_code);setFactor(r.data.id);
        return;
      }
      if(action==="cancel"){
        if(!qr||!factor) throw Error();
        const list=await auth.mfa.listFactors();
        if(list.error||!list.data.all.some(f=>f.id===factor&&f.status==="unverified")) throw Error();
        if((await auth.mfa.unenroll({factorId:factor})).error) throw Error();
        setQr("");setFactor("");setOpen(false);return;
      }
      if(action==="verify"){
        const r=await auth.mfa.challengeAndVerify({factorId:factor,code});
        if(r.error) throw Error();
        setQr("");
      }
      const factors=await auth.mfa.listFactors();
      const level=await auth.mfa.getAuthenticatorAssuranceLevel();
      if(factors.error||level.error) throw Error();
      setFactor(factors.data.totp[0]?.id??"");
      setVerified(level.data.currentLevel==="aal2");
      setOpen(true);
    }catch{
      setError(action==="verify"?"Verification failed. Check your device time and try a fresh code.":"Could not update authenticator settings. Check your session and retry.");
    }finally{setCode("");setBusy(false);}
  }
  return <section className="mb-6 rounded-xl border bg-card p-5" aria-labelledby="factor-title">
    <h2 id="factor-title" className="text-lg font-semibold">Account verification</h2>
    <p className="mb-3 text-sm text-muted-foreground">Platform administration requires a verified session and a separate role assignment.</p>
    {error&&<p role="alert" className="mb-2 text-sm">{error}</p>}
    {!open?<Button disabled={busy} onClick={()=>void run("check")}>Check verification</Button>
     :verified?<p role="status">This session has passed two-step verification. <a href="/app/education" className="underline">Open Course Studio</a></p>
     :!factor?<Button disabled={busy} onClick={()=>void run("enrol")}>Set up authenticator</Button>
     :<form className="max-w-sm space-y-3" onSubmit={e=>{e.preventDefault();if(/^\d{6}$/.test(code))void run("verify")}}>
       {qr&&<><p>Scan privately with your authenticator app. Keep this code confidential.</p><img className="w-52 max-w-full bg-white p-3" src={qr} alt="Authenticator enrolment QR code"/></>}
       <label className="block">Six-digit authenticator code<Input value={code} inputMode="numeric" autoComplete="one-time-code" required maxLength={6} onChange={e=>setCode(e.target.value.replace(/\D/g,""))}/></label>
       <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy||code.length!==6}>Verify code</Button>
       {qr&&<Button type="button" variant="outline" disabled={busy} onClick={()=>void run("cancel")}>Cancel setup</Button>}</div>
     </form>}
  </section>;
}
