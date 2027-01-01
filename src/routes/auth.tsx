import { pendingWorkspace, takeWorkspace } from "@/components/app/return-path";
import { screenPreset } from "@/modules/screens/sources";
import {
  createFileRoute,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight, ArrowLeft, Eye, EyeOff } from "lucide-react";
import { usePromo, PromoLanguageSelect } from "@/lib/promo-lang";
import { accessCopy } from "@/components/brand/access-copy";
import products from "../../native/workspace/workflows.json";
import "@/components/brand/access.css";
import { OmniqoraLogo } from "@/components/brand/omniqora-logo";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — OmniQora" },
      { name: "description", content: "Sign in to your OmniQora workspace." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { lang, dir, c } = usePromo();
  const copy = accessCopy[lang];
  const [target, setTarget] = useState<string | null>(null);
  const [caps, setCaps] = useState(false);
  useEffect(() => setTarget(pendingWorkspace()), []);
  const hash = useLocation({ select: (location) => location.hash });
  const launch = screenPreset("#" + hash) ? hash : "";
  const product = !launch && products.find((p) => p.path === target);
  const [mode, setMode] = useState<"signin" | "signup" | "request" | "reset">(
    "signin",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, showPassword] = useState(false);
  useEffect(() => showPassword(false), [mode]);
  const [busy, setBusy] = useState(false);

  const [notice, setNotice] = useState<keyof typeof copy | "">("");

  const [recoveryUser, setRecoveryUser] = useState("");
  const [destination] = useState(() => ({ path: "" }));
  useEffect(() => {
    const callback = new URLSearchParams(window.location.hash.slice(1));
    if (callback.has("error") || callback.has("error_code")) {
      window.history.replaceState(window.history.state, "", "/auth");
      setNotice("invalid");
    }
    let recovering = false;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) {
        recovering = true;
        setRecoveryUser(session.user.id);
        setMode("reset");
        setPassword("");
        setNotice("");
      }
    });
    let active = true;
    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!active) return;
        if (error) return setNotice("invalid");
        if (!recovering && callback.get("type") === "recovery") {
          if (!data.session) setNotice("invalid");
          return;
        }
        if (!recovering && data.session) {
          const current = await supabase.auth.getUser();
          if (!active || recovering) return;
          if (current.error || current.data.user?.id !== data.session.user.id) {
            setNotice("invalid");
            return;
          }
          navigate(
            launch
              ? { to: "/app/connected-operations", hash: launch }
              : {
                  to: (destination.path ||= takeWorkspace()) as "/app",
                  replace: true,
                },
          );
        }
      })
      .catch(() => {
        if (active) setNotice("invalid");
      });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [navigate, launch, destination]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setNotice("");
    setBusy(true);
    try {
      if (mode === "request") {
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo: new URL("/auth", window.location.origin).href,
          },
        );
        if (error) throw error;
        setMode("signin");
        setNotice("sent");
        return;
      }
      if (mode === "reset") {
        const current = await supabase.auth.getUser();
        if (
          !recoveryUser ||
          current.error ||
          current.data.user?.id !== recoveryUser
        )
          throw Error();
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setPassword("");
        setRecoveryUser("");
        await navigate({
          to: (destination.path ||= takeWorkspace()) as "/app",
          replace: true,
        });
        return;
      }
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth` },
        });
        if (error) throw error;
        if (!data.session) {
          setPassword("");
          setMode("signin");
          setNotice("confirm");
          return;
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error || !data.session) throw error;
      }
      navigate(
        launch
          ? { to: "/app/connected-operations", hash: launch }
          : {
              to: (destination.path ||= takeWorkspace()) as "/app",
              replace: true,
            },
      );
    } catch {
      setNotice(
        mode === "reset" || mode === "request"
          ? "recoveryError"
          : mode === "signin"
            ? "loginError"
            : "signupError",
      );
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const res = await lovable.auth.signInWithOAuth("google", {
        extraParams: { prompt: "select_account" },
        redirect_uri: new URL("/auth", window.location.origin).href,
      });
      if (res.error) throw res.error;
      if (res.redirected) return;
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) throw error;
      await navigate(
        launch
          ? { to: "/app/connected-operations", hash: launch }
          : {
              to: (destination.path ||= takeWorkspace()) as "/app",
              replace: true,
            },
      );
    } catch {
      setNotice("googleError");
    } finally {
      setBusy(false);
    }
  };

  const submitLabel = {
    signin: copy.submit,
    signup: copy.join,
    request: copy.send,
    reset: copy.save,
  }[mode];
  const changeMode = (next: "signin" | "request" | "signup") => {
    setPassword("");
    showPassword(false);
    setNotice("");
    setCaps(false);
    setMode(next);
  };
  return (
    <main dir={dir} className="oq-access dark">
      <header>
        <a href="/" aria-label={copy.home}>
          <OmniqoraLogo size="sm" showSlogan={false} />
        </a>
        <PromoLanguageSelect compact />
      </header>
      <div className="oq-entry">
        <section className="oq-arrival">
          <svg aria-hidden viewBox="0 0 600 600" fill="none">
            <defs>
              <linearGradient id="access-ink">
                <stop stopColor="#6082ff" />
                <stop offset="1" stopColor="#50ffd9" />
              </linearGradient>
            </defs>
            {Array.from({ length: 42 }, (_, i) => (
              <ellipse
                key={i}
                cx={315 + i * 2}
                cy={320 + i * 1.5}
                rx={258 - i * 2.6}
                ry={163 - i * 1.3}
                transform={`rotate(${-38 + i * 1.9} 320 350)`}
                stroke="url(#access-ink)"
                strokeWidth="1.4"
              />
            ))}
          </svg>
          {product ? (
            <>
              <p>{copy.next}</p>
              <h2 dir="ltr">
                OmniQora <em>{product.labels[lang]}</em>
              </h2>
              <div>{product.description[lang]}</div>
            </>
          ) : (
            <h2>
              {c.hero.titleA} <em>{c.hero.titleB}</em>
            </h2>
          )}
          <a href="/features">
            {copy.products}
            <ArrowRight size={18} aria-hidden />
          </a>
        </section>
        <section className="oq-access-form" aria-labelledby="access-heading">
          <h1 id="access-heading" aria-live="polite">
            {copy[mode]}
          </h1>
          <p>
            {
              copy[
                (mode + "Help") as
                  "signinHelp" | "requestHelp" | "signupHelp" | "resetHelp"
              ]
            }
          </p>
          {(mode === "signin" || mode === "signup") && (
            <>
              <Button
                type="button"
                className="oq-google"
                onClick={google}
                disabled={busy}
              >
                {copy.google}
              </Button>
              <div className="oq-divider">{copy.or}</div>
            </>
          )}
          <div
            role="status"
            className="oq-feedback"
            data-success={notice === "sent" || notice === "confirm"}
          >
            {notice && copy[notice]}
          </div>
          <form aria-busy={busy} onSubmit={submit}>
            {mode !== "reset" && (
              <div>
                <Label htmlFor="email">{copy.email}</Label>
                <Input
                  id="email"
                  name="email"
                  dir="ltr"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  disabled={busy}
                />
              </div>
            )}
            {mode !== "request" && (
              <div>
                <Label htmlFor="password">
                  {mode === "reset" ? copy.newPassword : copy.password}
                </Label>
                <div className="oq-secret">
                  <Input
                    id="password"
                    name="password"
                    type={visible ? "text" : "password"}
                    value={password}
                    required
                    autoComplete={
                      mode === "signin" ? "current-password" : "new-password"
                    }
                    minLength={mode !== "signin" ? 8 : undefined}
                    disabled={busy}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
                    onBlur={() => setCaps(false)}
                  />
                  <button
                    type="button"
                    aria-label={visible ? copy.hide : copy.show}
                    aria-controls="password"
                    onClick={() => showPassword(!visible)}
                  >
                    {visible ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
                {caps && <small role="status">{copy.caps}</small>}
                {mode === "signup" && <small>{copy.resetHelp}</small>}
                {mode === "signin" && (
                  <button
                    className="oq-forgot"
                    type="button"
                    disabled={busy}
                    onClick={() => changeMode("request")}
                  >
                    {copy.forgot}
                  </button>
                )}
              </div>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? copy.wait : submitLabel}
              {!busy && <ArrowRight size={18} aria-hidden />}
            </Button>
          </form>
          {mode !== "reset" && (
            <button
              type="button"
              className="oq-switch-mode"
              disabled={busy}
              onClick={() =>
                changeMode(mode === "signin" ? "signup" : "signin")
              }
            >
              {mode === "signin" ? copy.register : copy.back}
            </button>
          )}
        </section>
      </div>
      <footer>
        <a href="/">
          <ArrowLeft size={16} aria-hidden />
          {copy.home}
        </a>
        <a href="/datenschutz">{copy.privacy}</a>
        <a href="/agb">{copy.terms}</a>
      </footer>
    </main>
  );
}
