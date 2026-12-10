"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, BookOpen, TriangleAlert, ScanSearch, Server, FileText, Settings, LogOut, GitBranch, Plug2, X } from "lucide-react";
import { useAuth } from "@/components/auth/auth-context";
import { Brand } from "../brand";

const groups = [
  { name: "Workspace", links: [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Incidents", href: "/incidents", icon: TriangleAlert },
    { label: "Investigations", href: "/investigations", icon: ScanSearch },
    { label: "Services", href: "/services", icon: Server },
  ] },
  { name: "Operations", links: [
    { label: "Workflows", href: "/workflows", icon: GitBranch },
    { label: "Integrations", href: "/integrations", icon: Plug2 },
    { label: "Reports", href: "/reports", icon: FileText },
    { label: "User guide", href: "/guide", icon: BookOpen },
    { label: "Settings", href: "/settings", icon: Settings },
  ] },
];

export default function Sidebar({ isOpen, setIsOpen }: { isOpen: boolean; setIsOpen: (open: boolean) => void }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = drawer.current;
    dialog?.showModal();
    const desktop = matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setIsOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      dialog?.close();
      desktop.removeEventListener("change", closeOnDesktop);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [isOpen, setIsOpen]);
  const content = <>
    <div className="rail-brand"><Brand href="/dashboard"/>{isOpen && <button aria-label="Close navigation" onClick={() => setIsOpen(false)}><X size={19}/></button>}</div>
    <nav aria-label="Workspace navigation" className="rail-links">{groups.map(group => <div key={group.name}>
      <h2>{group.name}</h2>{group.links.map(({ label, href, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return <Link className="rail-link" aria-current={active ? "page" : undefined} key={href} href={href} onClick={() => setIsOpen(false)}><Icon size={17}/>{label}</Link>;
      })}
    </div>)}</nav>
    <div className="rail-account"><div className="avatar">{user?.name?.slice(0,2).toUpperCase() || "U"}</div><div><strong>{user?.name}</strong><small>{user?.role}</small></div><button onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={16}/></button></div>
  </>;
  return <>
    <aside className="desktop-rail">{content}</aside>
    {isOpen && <dialog ref={drawer} id="workspace-drawer" aria-label="Workspace navigation" className="mobile-rail" onCancel={() => setIsOpen(false)} onClick={e => { if(e.target === e.currentTarget) setIsOpen(false); }}><div>{content}</div></dialog>}
  </>;
}
