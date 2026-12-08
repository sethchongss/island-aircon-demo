import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

/** Record drawers open from the URL (?job=IA-1018 or ?client=C001), so they work on every screen. */
export function useDrawers() {
  const [params, setParams] = useSearchParams();
  const set = useCallback(
    (key: "job" | "client", id?: string) => {
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          n.delete("job");
          n.delete("client");
          if (id) n.set(key, id);
          return n;
        },
        { replace: false },
      );
    },
    [setParams],
  );
  return {
    jobId: params.get("job") ?? undefined,
    clientId: params.get("client") ?? undefined,
    openJob: (id?: string) => set("job", id),
    openClient: (id?: string) => set("client", id),
    close: () => set("job"),
  };
}

export const TIME_OPTIONS: string[] = Array.from({ length: (19 - 8) * 4 }, (_, i) => {
  const m = 8 * 60 + i * 15;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

export const DURATION_OPTIONS = [30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240];

export function fmtDuration(m: number) {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`;
}
