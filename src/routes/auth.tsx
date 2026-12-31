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
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) return setNotice("Your session has expired. Please sign in again.");
      if (data.session) navigate(launch ? { to: "/app/connected-operations", hash: launch } : { to: "/app" });
    }).catch(() => {
      if (active) setNotice("Unable to check your session. Please sign in again.");
    });
    return () => { active = false; };
  }, [navigate, launch]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setNotice("");
    setBusy(true);
    try {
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
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error || !data.session) throw error;
      }
      navigate(launch ? { to: "/app/connected-operations", hash: launch } : { to: "/app" });
    } catch {
      setNotice(mode === "signin" ? "Sign-in failed. Check your email, password and connection, then try again." : "Could not create your account. Check your details and try again.");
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
        redirect_uri: new URL("/auth", window.location.origin).href,
      });
      if (res.error) throw res.error;
      if (res.redirected) return;
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) throw error;
      await navigate(launch ? { to: "/app/connected-operations", hash: launch } : { to: "/app" });
    } catch {
      setNotice("Google sign-in did not complete. Retry or use your email and password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-2 px-4">
      <Card className="w-full max-w-md p-5 sm:p-8">
        <a href="/" aria-label="OmniQora home" className="mb-6 inline-flex rounded-md focus-visible:outline-ring">
          <OmniqoraLogo size="sm" showSlogan={false} />
        </a>
        <h1 className="font-display text-2xl font-semibold">
          {mode === "signin" ? "Welcome back" : "Create your workspace"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "signin"
            ? "Sign in to your OmniQora workspace."
            : "One workspace per company. You can invite teammates later."}
        </p>

        <Button variant="outline" className="mt-6 w-full" onClick={google} disabled={busy}>
          Continue with Google
        </Button>

        <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-px flex-1 bg-border" /> or <div className="h-px flex-1 bg-border" />
        </div>

        <p role="status" className="text-sm text-foreground empty:sr-only mb-3">{notice}</p>
        <form aria-busy={busy} onSubmit={submit} className="space-y-4">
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
          <div>
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={mode === "signup" ? 8 : undefined}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
            />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "…" : mode === "signin" ? "Sign in" : "Create account"}
          </Button>
        </form>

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
      </Card>
    </div>
  );
}
