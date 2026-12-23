import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

/** Counts from the currently shown value to `target`, so live updates don't restart from zero. */
export default function useCountUp(target, active, duration = 1400) {
  const reduce = useReducedMotion();
  const [value, setValue] = useState(0);
  const shown = useRef(0);
  useEffect(() => {
    if (!active || target == null) return undefined;
    if (reduce) { shown.current = target; setValue(target); return undefined; }
    const from = shown.current;
    let raf; let t0;
    const tick = (t) => {
      t0 ??= t;
      const p = Math.min((t - t0) / duration, 1);
      const v = Math.round(from + (target - from) * (1 - (1 - p) ** 3));
      shown.current = v; setValue(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, active, duration, reduce]);
  return value;
}
