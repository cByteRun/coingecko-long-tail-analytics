import { useEffect, useRef, useState } from 'react';

// Shared width observation follows the Bklit UI sparkline registry:
// https://bklit.com/docs/components/sparkline
const listeners = new WeakMap<Element, () => void>();
let observer: ResizeObserver | undefined;

export function useChartWidth<T extends Element>(fallback: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const width = Math.floor(element.getBoundingClientRect().width);
      if (width > 0) setWidth(width);
    };
    update();
    observer ??= new ResizeObserver((entries) => {
      for (const entry of entries) listeners.get(entry.target)?.();
    });
    listeners.set(element, update);
    observer.observe(element);
    return () => {
      observer?.unobserve(element);
      listeners.delete(element);
    };
  });
  return [ref, width] as const;
}
