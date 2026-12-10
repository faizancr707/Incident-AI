import { type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/brand";
import { EngineFigure } from "@/components/engine-figure";
import "./auth.css";

export function AuthFrame({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <main id="main-content" className="auth-page">
    <header className="auth-nav"><Brand/><Link href="/"><ArrowLeft size={15}/>Back to home</Link></header>
    <div className="auth-layout"><div className="auth-card">
      <h1>{title}</h1><p>{description}</p>{children}
    </div><aside className="auth-visual"><EngineFigure compact/></aside></div>
  </main>;
}
