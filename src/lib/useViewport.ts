import { useEffect, useState } from "react";

// Rajat docs/HANDOFF.md:n kohdasta Responsiivisuus: <760 mobiili, ≥1100 leveä.
export interface Viewport {
  width: number;
  mobile: boolean;
  wide: boolean;
}

export const viewportOf = (width: number): Viewport => ({ width, mobile: width < 760, wide: width >= 1100 });

export function useViewport(): Viewport {
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 1280 : window.innerWidth));
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return viewportOf(width);
}
