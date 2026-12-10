"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Menu, PanelsTopLeft, Settings2 } from "lucide-react";

export default function TopBar({ onMenuClick, open }: { onMenuClick: () => void; open: boolean }) {
  const [, section, detail] = usePathname().split("/");
  return <header className="workspace-bar">
    <button className="open-rail" onClick={onMenuClick} aria-label="Open workspace navigation" aria-haspopup="dialog" aria-expanded={open}><Menu size={20}/></button>
    <nav className="crumbs" aria-label="Breadcrumb"><PanelsTopLeft size={16}/><Link href="/dashboard">Workspace</Link><ChevronRight size={13}/><Link href={"/"+section}>{section}</Link>{detail && <><ChevronRight size={13}/><span>{detail}</span></>}</nav>
    <Link className="settings-shortcut" href="/settings" aria-label="Workspace settings" title="Workspace settings"><Settings2 size={17}/></Link>
  </header>;
}
