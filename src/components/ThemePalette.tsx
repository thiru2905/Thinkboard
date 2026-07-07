import { Check, Moon, Palette, Sun } from "lucide-react";

import {
  appearance,
  BACKGROUNDS,
  PALETTES,
  useAppearance,
  type BackgroundId,
} from "@/lib/appearance";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

function BgPreview({ id }: { id: BackgroundId }) {
  const base = "h-full w-full rounded-[5px]";
  if (id === "dots") {
    return (
      <div
        className={base}
        style={{
          backgroundImage:
            "radial-gradient(color-mix(in oklab, var(--foreground) 32%, transparent) 1px, transparent 1.5px)",
          backgroundSize: "7px 7px",
        }}
      />
    );
  }
  if (id === "grid") {
    return (
      <div
        className={base}
        style={{
          backgroundImage:
            "linear-gradient(color-mix(in oklab, var(--foreground) 26%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in oklab, var(--foreground) 26%, transparent) 1px, transparent 1px)",
          backgroundSize: "9px 9px",
        }}
      />
    );
  }
  return (
    <div className={cn(base, "text-[9px] text-muted-foreground grid place-items-center")}>—</div>
  );
}

export function ThemePalette({
  className = "",
  align = "end",
}: {
  className?: string;
  align?: "start" | "center" | "end";
}) {
  const { mode, palette, bg } = useAppearance();
  const dark = mode === "dark";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Appearance"
          className={cn(
            "inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-foreground/70 transition hover:text-foreground hover:bg-surface-hover",
            className,
          )}
        >
          <Palette className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-72">
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Mode</p>
            <div className="grid grid-cols-2 gap-2">
              {(["light", "dark"] as const).map((m) => {
                const active = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => appearance.setMode(m)}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm capitalize transition",
                      active
                        ? "border-primary bg-primary-soft text-foreground"
                        : "border-border bg-surface text-foreground/70 hover:bg-surface-hover",
                    )}
                  >
                    {m === "light" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Accent</p>
            <div className="flex flex-wrap gap-2">
              {PALETTES.map((p) => {
                const active = palette === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    title={p.label}
                    aria-label={p.label}
                    onClick={() => appearance.setPalette(p.id)}
                    className={cn(
                      "relative h-8 w-8 rounded-full border shadow-sm transition hover:scale-110",
                      active
                        ? "border-foreground ring-2 ring-ring ring-offset-2 ring-offset-popover"
                        : "border-border",
                    )}
                    style={{ backgroundColor: p.swatch }}
                  >
                    {active && (
                      <Check
                        className="absolute inset-0 m-auto h-4 w-4"
                        style={{ color: dark ? "#0d0d0d" : "#fff" }}
                        strokeWidth={3}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Background</p>
            <div className="grid grid-cols-3 gap-2">
              {BACKGROUNDS.map((b) => {
                const active = bg === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => appearance.setBackground(b.id)}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-md border p-2 text-[11px] transition",
                      active
                        ? "border-primary bg-primary-soft text-foreground"
                        : "border-border bg-surface text-muted-foreground hover:bg-surface-hover",
                    )}
                  >
                    <span className="h-9 w-full overflow-hidden rounded-[6px] border border-border bg-background">
                      <BgPreview id={b.id} />
                    </span>
                    {b.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
