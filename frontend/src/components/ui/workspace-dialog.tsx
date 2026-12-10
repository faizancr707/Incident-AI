"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function WorkspaceDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return <dialog className="workspace-dialog" ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }}>
    {children}
  </dialog>;
}
