import { CalendarPlus, ExternalLink, MapPin, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { fee, googleCalendarUrl, timeOf, typeStyle } from "@/lib/ui";
import type { RbEvent, RbStore } from "@/lib/core/types";
import { StoreAvatar } from "./StoreAvatar";

const iconBtn =
  "inline-flex size-9 items-center justify-center rounded-lg border text-muted-foreground transition hover:bg-accent hover:text-foreground whitespace-nowrap";

export function EventCard({ event: e, store, tz, isNew, showDate }: { event: RbEvent; store?: RbStore; tz: string; isNew?: boolean; showDate?: boolean }) {
  const t = typeStyle(e.type);
  const cap = e.capacity ?? 0;
  const pct = cap ? Math.min(100, Math.round((e.registered / cap) * 100)) : 0;
  const almostFull = cap > 0 && e.registered / cap >= 0.75;
  const left = cap ? cap - e.registered : null;
  const [time, ampm] = timeOf(e.startsAt, tz).split(" ");

  return (
    <article className="group relative overflow-hidden rounded-xl border bg-card/80 backdrop-blur transition-all hover:border-foreground/15 hover:bg-card hover:shadow-lg hover:shadow-black/10">
      <span className={cn("absolute inset-y-0 left-0 w-1", t.bar)} aria-hidden />

      <div className="grid gap-4 p-4 pl-5 sm:grid-cols-[72px_minmax(0,1fr)] lg:grid-cols-[72px_minmax(0,1fr)_220px] lg:items-center lg:gap-6">
        {/* Time */}
        <div className="flex items-baseline gap-1.5 sm:flex-col sm:items-start sm:gap-0">
          {showDate && (
            <span className="text-xs font-semibold tracking-wide whitespace-nowrap text-primary uppercase sm:mb-1">
              {new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(new Date(e.startsAt))}
            </span>
          )}
          <span className="text-2xl leading-none font-semibold tracking-tight tabular">{time}</span>
          <span className="text-xs font-medium text-muted-foreground">
            {ampm} {fmtZone(e.startsAt, tz)}
          </span>
        </div>

        {/* Details */}
        <div className="min-w-0">
          <h3 className="text-base leading-snug font-semibold text-balance">
            <a href={`/events/${e.id}/`} style={{ viewTransitionName: `ev-${e.id}` }} className="hover:text-primary hover:underline decoration-primary/40 underline-offset-4">
              {e.name}
            </a>
          </h3>
          <div className="mt-1.5 flex min-w-0 items-center gap-2 text-sm">
            <StoreAvatar store={store} size={22} className="rounded-md p-0.5" />
            {store ? (
              <a href={`/stores/${store.slug}/`} className="truncate font-medium text-foreground/90 hover:text-foreground hover:underline underline-offset-4">
                {store.name}
              </a>
            ) : (
              <span className="truncate font-medium text-foreground/90">Store</span>
            )}
            <span className="shrink-0 text-muted-foreground">· {e.city}</span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap", t.chip)}>
              <span className={cn("size-1.5 rounded-full", t.dot)} />
              {e.typeLabel}
            </span>
            <span
              className={cn(
                "inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap",
                e.free ? "border-prerift/30 text-prerift" : "text-foreground/85",
              )}
            >
              {fee(e)}
            </span>
            {isNew && (
              <span className="inline-flex h-6 items-center gap-1 rounded-full bg-primary/15 px-2.5 text-xs font-medium text-primary whitespace-nowrap">
                <Sparkles className="size-3" /> New
              </span>
            )}
            {e.details.length > 0 && <span className="text-xs text-muted-foreground">{e.details.join(" · ")}</span>}
          </div>
          {e.description && (
            <details className="mt-2 text-xs text-muted-foreground">
              <summary className="w-fit cursor-pointer select-none hover:text-foreground">Event notes</summary>
              <div className="prose prose-sm prose-rift mt-2 max-w-prose">
                {e.description.split(/\n{2,}|\n(?=[A-Z][^\n]{0,40}:)/).map((para, i) => (
                  <p key={i} className="whitespace-pre-line">{para}</p>
                ))}
              </div>
            </details>
          )}
        </div>

        {/* Seats + actions */}
        <div className="flex flex-col gap-3 sm:col-start-2 lg:col-start-auto">
          {cap > 0 && (
            <div>
              <div className="flex items-baseline justify-between text-xs">
                <span className={cn(almostFull ? "font-medium text-ticket" : "text-muted-foreground")}>
                  {left === 0 ? "Full" : almostFull ? `${left} seats left` : "Registered"}
                </span>
                <span className="text-muted-foreground tabular">
                  <span className="font-medium text-foreground">{e.registered}</span> / {cap}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className={cn("h-full rounded-full", almostFull ? "bg-ticket" : t.bar)} style={{ width: `${Math.max(pct, 3)}%` }} />
              </div>
            </div>
          )}
          <div className="flex gap-2">
            <a
              href={e.url}
              target="_blank"
              rel="noopener"
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 whitespace-nowrap"
            >
              Register <ExternalLink className="size-3.5" />
            </a>
            {(e.mapsUrl || store?.mapsUrl) && (
              <a href={e.mapsUrl ?? store!.mapsUrl!} target="_blank" rel="noopener" className={iconBtn} title="Directions" aria-label="Directions">
                <MapPin className="size-4" />
              </a>
            )}
            <a href={googleCalendarUrl(e, store)} target="_blank" rel="noopener" className={iconBtn} title="Add to Google Calendar" aria-label="Add to calendar">
              <CalendarPlus className="size-4" />
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}

function fmtZone(iso: string, tz: string) {
  return (
    new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" })
      .formatToParts(new Date(iso))
      .find((p) => p.type === "timeZoneName")?.value ?? ""
  );
}
