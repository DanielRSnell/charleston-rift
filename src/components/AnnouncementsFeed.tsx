import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, BellRing, ExternalLink, Megaphone, Ticket } from "lucide-react";
import { cn } from "@/lib/utils";
import { relative } from "@/lib/ui";
import type { Announcement } from "@/lib/core/types";

interface Props {
  announcements: Announcement[];
  updatedAt: string;
  limit?: number;
  compact?: boolean;
  defaultTicketsOnly?: boolean;
  /** Link shown in the card footer (compact sidebar use). */
  moreHref?: string;
}

const SEEN_KEY = "charleston-rift:announcements-seen";
const NOTIFY_KEY = "charleston-rift:notify";

const SOURCE_STYLE: Record<string, string> = {
  "@RiftboundOP": "text-primary",
  "@RiftboundReport": "text-skirmish",
  Riftwatch: "text-prerift",
};

export default function AnnouncementsFeed({ announcements, updatedAt: initialUpdated, limit, compact, defaultTicketsOnly, moreHref }: Props) {
  const [items, setItems] = useState(announcements);
  const [updatedAt, setUpdatedAt] = useState(initialUpdated);
  const [ticketsOnly, setTicketsOnly] = useState(!!defaultTicketsOnly);
  const [source, setSource] = useState<string | null>(null);
  const [lastSeen, setLastSeen] = useState<string | null>(null);
  const [notify, setNotify] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const known = useRef(new Set(announcements.map((a) => a.id)));

  useEffect(() => {
    try {
      setLastSeen(localStorage.getItem(SEEN_KEY));
      setNotify(localStorage.getItem(NOTIFY_KEY) === "1" && "Notification" in window && Notification.permission === "granted");
    } catch {}
  }, []);

  // Poll the Worker for new posts every minute while the page is open.
  useEffect(() => {
    let alive = true;
    async function poll() {
      try {
        const r = await fetch("/api/announcements.json", { cache: "no-store" }).then((r) => r.json());
        if (!alive || !Array.isArray(r.announcements)) return;
        const fresh: Announcement[] = r.announcements.filter((a: Announcement) => !known.current.has(a.id));
        for (const a of fresh) known.current.add(a.id);
        if (fresh.length && localStorage.getItem(NOTIFY_KEY) === "1" && Notification.permission === "granted") {
          for (const a of fresh.filter((x) => x.ticket).slice(0, 3)) {
            const n = new Notification(`🎟 ${a.source}`, { body: a.title, tag: a.id });
            n.onclick = () => window.open(a.link, "_blank");
          }
        }
        setItems(r.announcements);
        setUpdatedAt(r.updatedAt);
      } catch {}
      setNow(Date.now());
    }
    poll();
    const id = setInterval(poll, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // Mark as seen when leaving, so "new" survives this visit.
  useEffect(() => {
    const mark = () => {
      try {
        if (items[0]) localStorage.setItem(SEEN_KEY, items[0].publishedAt);
      } catch {}
    };
    window.addEventListener("pagehide", mark);
    return () => window.removeEventListener("pagehide", mark);
  }, [items]);

  async function toggleNotify() {
    if (notify) {
      localStorage.setItem(NOTIFY_KEY, "0");
      setNotify(false);
      return;
    }
    if (!("Notification" in window)) return;
    const p = await Notification.requestPermission();
    if (p === "granted") {
      localStorage.setItem(NOTIFY_KEY, "1");
      setNotify(true);
    }
  }

  const sources = useMemo(() => [...new Set(items.map((a) => a.source))], [items]);
  const list = items.filter((a) => (!ticketsOnly || a.ticket) && (!source || a.source === source)).slice(0, limit ?? 200);
  const ticketCount = items.filter((a) => a.ticket).length;

  return (
    <div className={cn("overflow-hidden rounded-xl border bg-card/70 backdrop-blur", !compact && "shadow-sm")}>
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <Megaphone className="size-4 shrink-0 text-primary" />
        <h2 className="truncate text-sm font-semibold">Announcements</h2>
        {!compact && <span className="hidden text-xs whitespace-nowrap text-muted-foreground sm:inline">Updated {relative(updatedAt, now)}</span>}
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <button
            onClick={() => setTicketsOnly(!ticketsOnly)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition",
              ticketsOnly ? "border-ticket/30 bg-ticket/12 text-ticket" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Ticket className="size-3" /> Tickets <span className="tabular opacity-60">{ticketCount}</span>
          </button>
          <button
            onClick={toggleNotify}
            title={notify ? "Browser alerts on for ticket posts" : "Get a browser alert for new ticket posts while this page is open"}
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-full border transition whitespace-nowrap",
              notify ? "border-primary/40 bg-primary/12 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {notify ? <BellRing className="size-3.5" /> : <Bell className="size-3.5" />}
          </button>
        </div>
      </div>
      {!compact && (
          <div className="flex flex-wrap gap-1 border-b px-3 py-2">
            {[null, ...sources].map((s) => (
              <button
                key={s ?? "all"}
                onClick={() => setSource(s)}
                className={cn(
                  "h-6 rounded-md px-2 text-xs transition",
                  source === s ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {s ?? "All sources"}
              </button>
            ))}
          </div>
        )}

      <ul className={cn("divide-y", compact && "scroll-thin max-h-[520px] overflow-y-auto")}>
        {list.map((a) => {
          const isNew = lastSeen ? a.publishedAt > lastSeen : false;
          return (
            <li key={a.id} className={cn("group relative px-4 py-3 transition hover:bg-accent/40", a.ticket && "bg-ticket/[0.04]")}>
              {a.ticket && <span className="absolute inset-y-0 left-0 w-0.5 bg-ticket" aria-hidden />}
              <div className="flex min-w-0 items-center gap-2 pr-5 text-xs whitespace-nowrap">
                <span className={cn("truncate font-semibold", SOURCE_STYLE[a.source] ?? "text-foreground")}>{a.source}</span>
                <span className="shrink-0 text-muted-foreground">{relative(a.publishedAt, now)}</span>
                {a.ticket && (
                  <span className="inline-flex h-4 shrink-0 items-center gap-1 rounded-full bg-ticket/15 px-1.5 text-[10px] font-semibold text-ticket uppercase whitespace-nowrap">
                    <Ticket className="size-2.5" /> Tickets
                  </span>
                )}
                {isNew && <span className="size-1.5 rounded-full bg-primary" title="New since your last visit" />}
              </div>
              <a href={a.link} target="_blank" rel="noopener" className="mt-1 block text-sm leading-snug after:absolute after:inset-0">
                <span className={cn("whitespace-pre-line", compact && "line-clamp-3")}>{a.title}</span>
              </a>
              {!compact && a.text && (
                <div className="prose prose-sm prose-rift mt-1.5 max-w-none line-clamp-4 text-[13px]">
                  <p className="whitespace-pre-line">{linkify(a.text)}</p>
                </div>
              )}
              <ExternalLink className="absolute top-3 right-3 size-3.5 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
            </li>
          );
        })}
        {list.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted-foreground">Nothing here yet.</li>}
      </ul>
      {moreHref && (
        <div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
          <span className="whitespace-nowrap">Updated {relative(updatedAt, now)}</span>
          <a href={moreHref} className="font-medium whitespace-nowrap text-foreground/80 transition hover:text-primary">
            View all →
          </a>
        </div>
      )}
    </div>
  );
}

function linkify(text: string) {
  return text.split(/(https?:\/\/[^\s)]+)/g).map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part} target="_blank" rel="noopener" className="relative z-10 whitespace-nowrap" title={part}>
        {shortUrl(part)}
      </a>
    ) : (
      part
    ),
  );
}

function shortUrl(url: string) {
  const bare = url.replace(/^https?:\/\/(www\.)?/, "");
  return bare.length > 30 ? bare.slice(0, 28) + "…" : bare;
}
