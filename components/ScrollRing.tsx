"use client";

import { useEffect, useRef } from "react";

const R = 250;
const C = 2 * Math.PI * R;

/** Signature move: the open ring closes as the hero scrolls away (the loop closes when the tool is returned). */
export default function ScrollRing() {
  const circle = useRef<SVGCircleElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let target = 0;
    let current = 0;
    let last = performance.now();
    let raf = 0;
    const read = () => {
      const h = box.current?.parentElement?.offsetHeight ?? window.innerHeight;
      target = Math.min(1, Math.max(0, window.scrollY / h));
    };
    const paint = (p: number) => {
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      circle.current?.setAttribute("stroke-dasharray", `${C * (0.6 + 0.4 * eased)} ${C}`);
      if (box.current) box.current.style.transform = `translateY(${p * -12}vh) rotate(${p * 40}deg)`;
    };
    paint(0);
    if (reduce) {
      paint(0.35);
      return;
    }
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      current += (target - current) * (1 - Math.exp(-6 * dt));
      paint(current);
      raf = requestAnimationFrame(tick);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("scroll", read);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="ring" ref={box} aria-hidden="true">
      <svg viewBox="0 0 600 600">
        <circle ref={circle} cx="300" cy="300" r={R} />
      </svg>
    </div>
  );
}
