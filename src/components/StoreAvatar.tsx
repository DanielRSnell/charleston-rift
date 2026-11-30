import { useState } from "react";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/ui";
import type { RbStore } from "@/lib/core/types";

// Deterministic hue per store so initials badges are distinguishable.
const hue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

export function StoreAvatar({ store, size = 32, className }: { store?: RbStore; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const name = store?.name ?? "?";
  const box = { width: size, height: size };
  if (store?.favicon && !failed) {
    return (
      <span
        className={cn("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white p-1 shadow-xs", className)}
        style={box}
      >
        <img src={store.favicon} alt="" className="size-full object-contain" loading="lazy" onError={() => setFailed(true)} />
      </span>
    );
  }
  const h = hue(name);
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-lg border font-semibold tracking-tight", className)}
      style={{
        ...box,
        fontSize: size * 0.38,
        color: `oklch(0.85 0.1 ${h})`,
        background: `linear-gradient(135deg, oklch(0.42 0.12 ${h}), oklch(0.3 0.09 ${(h + 40) % 360}))`,
        borderColor: `oklch(0.55 0.12 ${h} / 0.5)`,
      }}
    >
      {initials(name)}
    </span>
  );
}
