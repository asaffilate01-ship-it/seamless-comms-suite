import { timingSafeEqual } from "node:crypto";
import { project, institutions } from "./connector.mjs";
const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });
const same = (a, b) => {
  const left = Buffer.from(a),
    right = Buffer.from(b);
  return (
    left.length === right.length &&
    left.length >= 32 &&
    timingSafeEqual(left, right)
  );
};
export async function gateway(request, env = process.env, remote = fetch) {
  try {
    if (
      request.method !== "POST" ||
      request.headers.get("content-type") !== "application/json"
    )
      return reply({}, 405);
    const authorization = request.headers.get("authorization");
    if (!authorization?.startsWith("Bearer ")) return reply({}, 401);
    const token = authorization.slice(7);
    const read = request.body.getReader(),
      chunks = [];
    let bytes = 0;
    for (;;) {
      const { value, done } = await read.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 6000000) {
        await read.cancel();
        return reply({}, 413);
      }
      chunks.push(value);
    }
    const { action, institution, data } = JSON.parse(
      Buffer.concat(chunks).toString(),
    );
    if (!institutions.includes(institution)) return reply({}, 403);
    const mapping = JSON.parse(env.OQ_EDUCATION_SPACES || "{}")[institution];
    if (
      !mapping?.enabled ||
      !mapping.space ||
      !(Date.parse(mapping.expires) > Date.now())
    )
      return reply({}, 403);
    const connector = ["pending", "ack"].includes(action);
    let subject;
    if (connector) {
      const name = mapping.secretEnv;
      if (
        !/^OQ_EDU_RECEIVER_[A-Z0-9_]+$/.test(name) ||
        !same(token, env[name] || "")
      )
        return reply({}, 403);
      subject = mapping.receiver;
    } else {
      if (!["list", "read", "save", "approve", "review", "review_step", "live"].includes(action))
        return reply({}, 403);
      const origin = new URL(env.OQ_AUTH_URL);
      if (origin.protocol !== "https:" || origin.origin!==new URL(env.SUPABASE_URL).origin) return reply({}, 403);
      const omniqora = async (path) => {
        const result = await remote(origin.origin + path, {
          headers: { authorization, apikey: env.OQ_AUTH_PUBLIC_KEY },
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
        return result.ok ? result.json() : null;
      };
      const user = await omniqora("/auth/v1/user");
      if (
        !user?.id ||
        !mapping.staff?.includes(user.id) ||
        !JSON.parse(env.OQ_STUDIO_GRANTS || "{}")[user.id]?.includes(
          institution,
        ) ||
        !user.factors?.some(
          (f) => f.status === "verified" && f.factor_type === "totp",
        )
      )
        return reply({}, 403);
      const jwt = JSON.parse(
        Buffer.from(token.split(".")[1], "base64url").toString(),
      );
      if (
        jwt.aal !== "aal2" ||
        jwt.sub !== user.id ||
        !(jwt.exp > Date.now() / 1000)
      )
        return reply({}, 403);
      const admin=await remote(origin.origin+"/rest/v1/rpc/is_platform_admin",{
        method:"POST",headers:{authorization,apikey:env.OQ_AUTH_PUBLIC_KEY,"content-type":"application/json"},
        body:JSON.stringify({_user:user.id}),redirect:"error",signal:AbortSignal.timeout(8000)
      });
      if(!admin.ok || await admin.json()!==true)return reply({},403);
      subject = user.id;
    }
    if (
      !subject ||
      !env.SUPABASE_SERVICE_ROLE_KEY ||
      new URL(env.SUPABASE_URL).protocol !== "https:"
    )
      return reply({}, 503);
    const args = {
      institution,
      id: data?.id,
      revision: data?.revision,
      event: data?.event,
    };
    if(action==="review_step") Object.assign(args,{task:data.task,step:data.step,evidence:data.evidence,citation:data.citation});
    if (action === "save") {
      args.draft = data.draft;
      args.learner = project(data.draft, institution);
    }
    const secret = env.SUPABASE_SERVICE_ROLE_KEY;
    const result = await remote(
      new URL("/rest/v1/rpc/omni_course_v1", env.SUPABASE_URL),
      {
        method: "POST",
        headers: {
          authorization: "Bearer " + secret,
          apikey: secret,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          p_action: connector || action==="approve" || action==="live" ? "interop_"+action : action,
          p_subject: subject,
          p_space: mapping.space,
          p_data: args,
        }),
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!result.ok)
      return reply({}, (await result.json()).code === "40001" ? 409 : 403);
    return reply(await result.json());
  } catch {
    return reply({}, 400);
  }
}
