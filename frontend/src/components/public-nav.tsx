"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Brand } from "./brand";

const links = [["Platform", "#features"], ["How it works", "#how-it-works"], ["Integrations", "#integrations"], ["Security", "#security"]];
export function PublicNav() {
  const [open, setOpen] = useState(false);
  return <header className="public-header" onKeyDown={e => { if(e.key === "Escape") setOpen(false); }}>
    <div className="public-width nav-inner">
      <Brand/>
      <nav className="desktop-nav" aria-label="Main navigation">{links.map(([label, href]) => <a key={href} href={href}>{label}</a>)}</nav>
      <div className="nav-actions"><Link href="/signin" className="sign-in-link">Sign in</Link><Link href="/signup" className="ui-button ink-button">Get started <ArrowUpRight size={15}/></Link>
        <button className="mobile-menu-button" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-links" onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button></div>
    </div>
    {open && <nav id="mobile-links" aria-label="Mobile navigation" className="mobile-links">{[...links, ["Sign in", "/signin"]].map(([label, href]) => <Link key={href} onClick={() => setOpen(false)} href={href}>{label}</Link>)}</nav>}
  </header>;
}
