import { takeWorkspace } from "@/components/app/return-path";
import { screenPreset } from "@/modules/screens/sources";
import { createFileRoute, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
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
  const hash = useLocation({ select: (location) => location.hash });
  const launch = screenPreset("#" + hash) ? hash : "";
  const [mode, setMode] = useState<"signin" | "signup" | "request" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, showPassword] = useState(false);
  useEffect(() => showPassword(false), [mode]);
  const [busy, setBusy] = useState(false);

  const [notice, setNotice] = useState("");

  const [recoveryUser, setRecoveryUser] = useState("");
  const [destination] = useState(() => ({ path: "" }));
  useEffect(() => {
    const callback = new URLSearchParams(window.location.hash.slice(1));
    if (callback.has("error") || callback.has("error_code")) {
      window.history.replaceState(window.history.state, "", "/auth");
      setNotice(
        "This link expired or could not be verified. Try signing in or request a new link.",
      );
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
        if (error) return setNotice("Your session has expired. Please sign in again.");
        if (!recovering && callback.get("type") === "recovery") {
          if (!data.session)
            setNotice("This recovery link is invalid or expired. Please request a new link.");
          return;
        }
        if (!recovering && data.session) {
          const current = await supabase.auth.getUser();
          if (!active || recovering) return;
          if (current.error || current.data.user?.id !== data.session.user.id) {
            setNotice("Your session could not be verified. Please sign in again.");
            return;
          }
          navigate(
            launch
              ? { to: "/app/connected-operations", hash: launch }
              : { to: (destination.path ||= takeWorkspace()) as "/app", replace: true },
          );
        }
      })
      .catch(() => {
        if (active) setNotice("Unable to check your session. Please sign in again.");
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
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: new URL("/auth", window.location.origin).href,
        });
        if (error) throw error;
        setMode("signin");
        setNotice("If this email is registered, check your inbox for a recovery link.");
        return;
      }
      if (mode === "reset") {
        const current = await supabase.auth.getUser();
        if (!recoveryUser || current.error || current.data.user?.id !== recoveryUser) throw Error();
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setPassword("");
        setRecoveryUser("");
        await navigate({ to: (destination.path ||= takeWorkspace()) as "/app", replace: true });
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
          setNotice("Check your inbox for a confirmation link before signing in.");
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
          : { to: (destination.path ||= takeWorkspace()) as "/app", replace: true },
      );
    } catch {
      setNotice(
        mode === "reset" || mode === "request"
          ? "Recovery did not complete. Request a fresh link and try again."
          : mode === "signin"
            ? "Sign-in failed. Check your email, password and connection, then try again."
            : "Could not create your account. Check your details and try again.",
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
          : { to: (destination.path ||= takeWorkspace()) as "/app", replace: true },
      );
    } catch {
      setNotice("Google sign-in did not complete. Retry or use your email and password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-2 px-4">
      <Card className="w-full max-w-md p-5 sm:p-8">
        <a
          href="/"
          aria-label="OmniQora home"
          className="mb-6 inline-flex rounded-md focus-visible:outline-ring"
        >
          <OmniqoraLogo size="sm" showSlogan={false} />
        </a>
        <h1 className="font-display text-2xl font-semibold">
          {mode === "request"
            ? "Recover access"
            : mode === "reset"
              ? "Choose a new password"
              : mode === "signin"
                ? "Welcome back"
                : "Create your workspace"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "request"
            ? "Enter your account email."
            : mode === "reset"
              ? "Use at least eight characters."
              : mode === "signin"
                ? "Sign in to your OmniQora workspace."
                : "One workspace per company. You can invite teammates later."}
        </p>

        {(mode === "signin" || mode === "signup") && (
          <>
            {" "}
            <Button variant="outline" className="mt-6 w-full" onClick={google} disabled={busy}>
              Continue with Google
            </Button>
            <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
              <div className="h-px flex-1 bg-border" /> or <div className="h-px flex-1 bg-border" />
            </div>
          </>
        )}

        <p role="status" className="text-sm text-foreground empty:sr-only mb-3">
          {notice}
        </p>
        <form aria-busy={busy} onSubmit={submit} className="space-y-4">
          {mode !== "reset" && (
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
          )}
          {mode !== "request" && (
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type={visible ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode !== "signin" ? 8 : undefined}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
              />
              <button
                type="button"
                className="min-h-11 text-sm font-medium text-primary"
                aria-controls="password"
                onClick={() => showPassword(!visible)}
              >
                {visible ? "Hide password" : "Show password"}
              </button>
            </div>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy
              ? "…"
              : mode === "request"
                ? "Send recovery link"
                : mode === "reset"
                  ? "Save password"
                  : mode === "signin"
                    ? "Sign in"
                    : "Create account"}
          </Button>
        </form>

        {mode === "signin" && (
          <button
            type="button"
            className="mt-2 min-h-11 w-full text-sm font-medium text-primary"
            disabled={busy}
            onClick={() => {
              setNotice("");
              setPassword("");
              setMode("request");
            }}
          >
            Forgot password?
          </button>
        )}
        {mode !== "reset" && (
          <button
            type="button"
            className="mt-4 min-h-11 w-full text-center text-sm text-muted-foreground hover:text-foreground"
            disabled={busy}
            onClick={() => {
              setNotice("");
              setPassword("");
              setMode(mode === "signin" ? "signup" : "signin");
            }}
          >
            {mode === "signin" ? "Need an account? Sign up" : "Already have an account? Sign in"}
          </button>
        )}
      </Card>
    </div>
  );
}
