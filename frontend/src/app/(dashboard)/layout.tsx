"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "@/components/layout/sidebar";
import TopBar from "@/components/layout/top-bar";
import { useAuth } from "@/components/auth/auth-context";
import { RequestState } from "@/components/ui/request-state";
import { LoaderCircle } from "lucide-react";
import "./workspace.css";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading, sessionError } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  useEffect(() => {
    if (!loading && !isAuthenticated && !sessionError) router.replace("/login?next=" + encodeURIComponent(location.pathname + location.search + location.hash));
  }, [isAuthenticated, loading, router, sessionError]);
  useEffect(() => setSidebarOpen(false), [pathname]);

  if (sessionError && !isAuthenticated) return <main id="main-content"><RequestState error={sessionError} retry={() => window.location.reload()}/></main>;
  if (loading || !isAuthenticated) return <main id="main-content" className="workspace-loading" role="status"><LoaderCircle className="animate-spin" size={20}/>Opening workspace…</main>;
  return <div className="workspace">
    <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen}/>
    <div className="workspace-shell">
      <TopBar onMenuClick={() => setSidebarOpen(true)} open={sidebarOpen}/>
      <main id="main-content" tabIndex={-1} className="workspace-main" data-section={pathname.split("/")[1]}>{children}</main>
    </div>
  </div>;
}
