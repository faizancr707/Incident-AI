"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/components/auth/auth-context";
import { AuthFrame } from "@/components/auth/auth-frame";

export default function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [created, setCreated] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { register } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!created) return;
    const timer = window.setTimeout(() => router.push("/dashboard"), 1200);
    return () => window.clearTimeout(timer);
  }, [created, router]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const result = await register(name, email, password);
      if (result.success) setCreated(true);
      else setError(result.error || "Registration failed. Please try again.");
    } catch {
      setError("Unable to reach the registration service. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }
  return <AuthFrame title="Create an account." description="Set up your account to start investigating production incidents.">
    <form onSubmit={submit}>
      <label>Full name<input type="text" name="name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} required/></label>
      <label>Email address<input type="email" name="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required/></label>
      <label>Password<input type="password" name="password" autoComplete="new-password" minLength={6} value={password} onChange={e => setPassword(e.target.value)} required/></label>
      {error && <div role="alert" className="auth-feedback">{error}</div>}
      {created && <div role="status" className="auth-feedback success">Account created. Opening your dashboard…</div>}
      <button type="submit" className="ui-button blue-button" disabled={submitting || created}>{submitting ? "Creating account…" : "Create account"}<ArrowRight size={16}/></button>
    </form>
    <p className="auth-switch">Already have an account? <Link href="/login">Sign in</Link></p>
  </AuthFrame>;
}
