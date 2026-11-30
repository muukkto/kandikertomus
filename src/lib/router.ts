import { useEffect, useState } from "react";

// Hash-navigointi: GitHub Pages ei ohjaa syväpolkuja index.html:ään, joten
// näkymät ovat muotoa #/kertomus/<id> ja #/esikatselu/<id>.
export type Route =
  | { view: "koti" }
  | { view: "kertomus"; id: string }
  | { view: "esikatselu"; id: string };

export function parseHash(hash: string): Route {
  const [, view, id] = hash.replace(/^#/, "").split("/");
  if ((view === "kertomus" || view === "esikatselu") && id) return { view, id: decodeURIComponent(id) };
  return { view: "koti" };
}

export function href(route: Route): string {
  return route.view === "koti" ? "#/" : `#/${route.view}/${encodeURIComponent(route.id)}`;
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(location.hash));
    addEventListener("hashchange", onChange);
    return () => removeEventListener("hashchange", onChange);
  }, []);
  return route;
}
