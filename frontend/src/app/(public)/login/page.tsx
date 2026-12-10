"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/components/auth/auth-context";
import { AuthFrame } from "@/components/auth/auth-frame";


export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { login } = useAuth();
  const router = useRouter();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (await login(email, password)) {
        const next = new URLSearchParams(location.search).get("next");
        const target = next && /^\/(?![\\/])/.test(next) ? next : "/dashboard";
        router.push(target);
      }
      else setError("Unable to sign in. Check your email and password, then try again.");
    } catch {
      setError("Unable to reach the authentication service. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }
  return <AuthFrame title="Welcome back." description="Sign in to your incident investigation workspace.">
    <form onSubmit={submit}>
      <label>Email address<input type="email" name="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required/></label>
      <label>Password<input type="password" name="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required/></label>
      {error && <div role="alert" className="auth-feedback">{error}</div>}
      <button className="ui-button blue-button" type="submit" disabled={submitting}>{submitting ? "Signing in…" : "Sign in"}<ArrowRight size={16}/></button>
    </form>
    <p className="auth-switch">New to Incident AI? <Link href="/signup">Create an account</Link></p>
  </AuthFrame>;
}
