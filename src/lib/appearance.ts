import { useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark";
export type PaletteId = "sand" | "indigo" | "violet" | "sky" | "emerald" | "rose" | "amber";
export type BackgroundId = "none" | "dots" | "grid";

export const PALETTES: { id: PaletteId; label: string; swatch: string }[] = [
  { id: "sand", label: "Sand", swatch: "oklch(0.52 0.045 65)" },
  { id: "indigo", label: "Indigo", swatch: "oklch(0.52 0.15 275)" },
  { id: "violet", label: "Violet", swatch: "oklch(0.52 0.18 305)" },
  { id: "sky", label: "Sky", swatch: "oklch(0.55 0.13 235)" },
  { id: "emerald", label: "Emerald", swatch: "oklch(0.55 0.13 155)" },
  { id: "rose", label: "Rose", swatch: "oklch(0.58 0.17 12)" },
  { id: "amber", label: "Amber", swatch: "oklch(0.62 0.14 70)" },
];

export const BACKGROUNDS: { id: BackgroundId; label: string }[] = [
  { id: "none", label: "None" },
  { id: "dots", label: "Dots" },
  { id: "grid", label: "Grid" },
];

const PALETTE_IDS = new Set(PALETTES.map((p) => p.id));
const BG_IDS = new Set(BACKGROUNDS.map((b) => b.id));

export type Appearance = { mode: ThemeMode; palette: PaletteId; bg: BackgroundId };

const STORAGE_KEY = "tb-appearance";
const DEFAULT: Appearance = { mode: "light", palette: "sand", bg: "none" };

const listeners = new Set<() => void>();
let state: Appearance = readInitial();

function prefersDark(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches
  );
}

function readInitial(): Appearance {
  if (typeof window === "undefined") return DEFAULT;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Appearance>;
      return {
        mode: p.mode === "dark" || p.mode === "light" ? p.mode : prefersDark() ? "dark" : "light",
        palette: p.palette && PALETTE_IDS.has(p.palette) ? p.palette : "sand",
        bg: p.bg && BG_IDS.has(p.bg) ? p.bg : "none",
      };
    }
  } catch {
    /* ignore */
  }
  // Migrate the legacy dark-mode key.
  const legacy = typeof window !== "undefined" ? localStorage.getItem("theme") : null;
  const mode: ThemeMode =
    legacy === "dark" ? "dark" : legacy === "light" ? "light" : prefersDark() ? "dark" : "light";
  return { ...DEFAULT, mode };
}

export function applyAppearance(s: Appearance = state) {
  if (typeof document === "undefined") return;
  const el = document.documentElement;
  el.classList.toggle("dark", s.mode === "dark");
  el.dataset.theme = s.palette;
  el.dataset.bg = s.bg;
}

function commit(next: Appearance) {
  state = next;
  applyAppearance(state);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    // Keep the legacy key roughly in sync for any older readers.
    localStorage.setItem("theme", state.mode);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export const appearance = {
  get: () => state,
  setMode: (mode: ThemeMode) => commit({ ...state, mode }),
  toggleMode: () => commit({ ...state, mode: state.mode === "dark" ? "light" : "dark" }),
  setPalette: (palette: PaletteId) => commit({ ...state, palette }),
  setBackground: (bg: BackgroundId) => commit({ ...state, bg }),
};

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => DEFAULT,
  );
}

/** Inline script (stringified) that applies saved appearance before first paint. */
export const APPEARANCE_INLINE_SCRIPT = `
(function(){try{
  var el=document.documentElement;
  var raw=localStorage.getItem('${STORAGE_KEY}');var s=raw?JSON.parse(raw):null;
  var mode=s&&(s.mode==='dark'||s.mode==='light')?s.mode:((localStorage.getItem('theme')==='dark')||(!localStorage.getItem('theme')&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light');
  el.classList.toggle('dark',mode==='dark');
  el.dataset.theme=(s&&s.palette)||'sand';
  el.dataset.bg=(s&&s.bg)||'none';
}catch(e){}})();
`;
