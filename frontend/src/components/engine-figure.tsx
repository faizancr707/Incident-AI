"use client";

import { useState, type PointerEvent } from "react";
import { motion, useMotionValue, useSpring, useReducedMotion } from "framer-motion";
import { AudioLines, Boxes, ScanLine } from "lucide-react";

const layers = [
  { name: "Ingest", title: "Telemetry intake", icon: AudioLines },
  { name: "Correlate", title: "Correlation core", icon: Boxes },
  { name: "Resolve", title: "Root cause analysis", icon: ScanLine },
];

export function EngineFigure({ compact = false }: { compact?: boolean }) {
  const [active, setActive] = useState(1);
  const reduce = useReducedMotion();
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const rotateX = useSpring(tiltX, { stiffness: 135, damping: 22 });
  const rotateY = useSpring(tiltY, { stiffness: 135, damping: 22 });
  function tilt(event: PointerEvent<HTMLElement>) {
    if (reduce || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    tiltX.set(-6 * ((event.clientY - rect.top) / rect.height - 0.5));
    tiltY.set(9 * ((event.clientX - rect.left) / rect.width - 0.5));
  }

  return <figure className={compact ? "engine-figure compact-engine" : "engine-figure"} onPointerMove={tilt} onPointerLeave={() => { tiltX.set(0); tiltY.set(0); }}>
    <figcaption className="engine-caption"><span className="fig-square"/> Investigation engine</figcaption>
    <div className="engine-cross" aria-hidden="true"/>
    <motion.div className="engine-object" style={{ rotateX: reduce ? 0 : rotateX, rotateY: reduce ? 0 : rotateY }}>
      <picture><source media="(max-width: 600px)" srcSet="/art/engine-512.webp"/>
        <img src={compact ? "/art/engine-512.webp" : "/art/engine-960.webp"} width="960" height="960" loading={compact ? "lazy" : "eager"} fetchPriority={compact ? "auto" : "high"} alt="Exploded view of the investigation engine with sapphire glass, a logic core, and a machined metal base."/>
      </picture>
    </motion.div>
    {!compact && <>
      <span className={"engine-tag tag-" + active} aria-live="polite"><i/>{layers[active].title}</span>
      <div className="layer-switch" aria-label="Investigation engine layers" role="group">
        {layers.map(({ name, icon: Icon }, index) => <button type="button" key={name} aria-pressed={active === index} onClick={() => setActive(index)}><Icon size={13}/>{name}</button>)}
      </div>
    </>}
  </figure>;
}
