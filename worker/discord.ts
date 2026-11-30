// Discord bot: slash commands over HTTP interactions, plus channel/webhook notifications from the cron.
import type { Announcement, PremierEvent, RbEvent, RbStore } from "../src/lib/core/types.ts";
import { announcementEmbed, chunk, eventEmbed, eventLine, premierEmbed, TYPE_COLORS, type Embed } from "../src/lib/core/discord.ts";
import { TOPICS, type Topic } from "../src/lib/core/discord-commands.ts";

export interface DiscordEnv {
  RB: KVNamespace;
  DISCORD_PUBLIC_KEY?: string;
  DISCORD_BOT_TOKEN?: string;
  DISCORD_APP_ID?: string;
  /** Optional comma-separated webhook URLs that receive every update (no bot needed). */
  DISCORD_WEBHOOKS?: string;
  SITE_URL?: string;
}

export interface Snapshot {
  events: RbEvent[];
  stores: RbStore[];
  premier: PremierEvent[];
  announcements: Announcement[];
}

interface Sub {
  channelId: string;
  guildId: string | null;
  topics: Topic[];
  addedAt: string;
}

const API = "https://discord.com/api/v10";
const EPHEMERAL = 64;

// ------------------------------------------------------------------ signature

const hex = (s: string) => new Uint8Array(s.match(/.{1,2}/g)!.map((b) => parseInt(b, 16)));

export async function verifyDiscord(req: Request, body: string, publicKey: string) {
  const sig = req.headers.get("x-signature-ed25519");
  const ts = req.headers.get("x-signature-timestamp");
  if (!sig || !ts) return false;
  try {
    const key = await crypto.subtle.importKey("raw", hex(publicKey), { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify("Ed25519", key, hex(sig), new TextEncoder().encode(ts + body));
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ interactions

const reply = (data: object) => Response.json({ type: 4, data: { allowed_mentions: { parse: [] }, ...data } });
const ephemeral = (content: string) => reply({ content, flags: EPHEMERAL });

const opt = (i: any, name: string) => i.data?.options?.find((o: any) => o.name === name)?.value;
const upcomingLocal = (s: Snapshot) => s.events.filter((e) => Date.parse(e.startsAt) > Date.now() - 2 * 3600_000);
const storeMap = (s: Snapshot) => new Map(s.stores.map((x) => [x.id, x]));

export async function handleInteraction(req: Request, env: DiscordEnv, snap: Snapshot, site: string): Promise<Response> {
  const body = await req.text();
  if (!env.DISCORD_PUBLIC_KEY || !(await verifyDiscord(req, body, env.DISCORD_PUBLIC_KEY))) {
    return new Response("invalid request signature", { status: 401 });
  }
  const i = JSON.parse(body);
  if (i.type === 1) return Response.json({ type: 1 }); // PING

  // Autocomplete for /store name
  if (i.type === 4) {
    const q = String(opt(i, "name") ?? "").toLowerCase();
    const choices = snap.stores
      .filter((s) => s.name.toLowerCase().includes(q))
      .slice(0, 25)
      .map((s) => ({ name: s.name.slice(0, 100), value: s.id }));
    return Response.json({ type: 8, data: { choices } });
  }
  if (i.type !== 2) return ephemeral("Unsupported interaction.");

  const stores = storeMap(snap);
  const local = upcomingLocal(snap);
  const footer = { text: `Charleston Rift · ${site.replace(/^https?:\/\//, "")}` };

  switch (i.data.name) {
    case "next": {
      const type = opt(i, "type");
      const count = Math.min(10, Math.max(1, Number(opt(i, "count") ?? 3)));
      const list = local.filter((e) => !type || e.type === type).slice(0, count);
      if (!list.length) return reply({ content: "No upcoming events of that type are listed yet." });
      const embeds = list.map((e) => eventEmbed(e, stores.get(e.storeId), site));
      embeds[embeds.length - 1]!.footer = footer;
      return reply({ embeds });
    }
    case "week": {
      const end = Date.now() + 7 * 86400_000;
      const list = local.filter((e) => Date.parse(e.startsAt) <= end);
      return reply({
        embeds: [
          {
            title: "This week around Charleston",
            url: site,
            color: TYPE_COLORS.BRAND,
            description: list.length ? list.map((e) => eventLine(e, stores.get(e.storeId))).join("\n").slice(0, 4000) : "No store events in the next 7 days.",
            footer,
          },
        ],
      });
    }
    case "premier": {
      const region = opt(i, "region") ?? "all";
      const today = new Date().toISOString().slice(0, 10);
      const list = snap.premier
        .filter((p) => p.endDate >= today && (region === "all" || (region === "us" ? !p.international : p.international)))
        .slice(0, 6);
      if (!list.length) return reply({ content: "No upcoming premier events found." });
      const embeds = list.map(premierEmbed);
      embeds[embeds.length - 1]!.footer = { text: `All premier events: ${site}/premier` };
      return reply({ embeds });
    }
    case "tickets": {
      const list = snap.announcements.filter((a) => a.ticket).slice(0, 5);
      if (!list.length) return reply({ content: "No recent ticket or badge posts." });
      return reply({ embeds: list.map(announcementEmbed) });
    }
    case "store": {
      const id = opt(i, "name");
      const store = stores.get(id) ?? snap.stores.find((s) => s.name.toLowerCase().includes(String(id).toLowerCase()));
      if (!store) return ephemeral("I don't know that store. Start typing and pick one from the list.");
      const list = local.filter((e) => e.storeId === store.id).slice(0, 8);
      const embed: Embed = {
        title: store.name,
        url: store.website ?? store.social[0] ?? store.mapsUrl ?? undefined,
        color: TYPE_COLORS.BRAND,
        description: [store.address, list.length ? "" : "No upcoming events listed.", ...list.map((e) => eventLine(e, undefined))]
          .filter((x) => x !== null)
          .join("\n")
          .slice(0, 4000),
        thumbnail: store.favicon ? { url: `${site}${store.favicon}` } : undefined,
        footer,
      };
      return reply({ embeds: [embed] });
    }
    case "subscribe": {
      if (!i.channel_id) return ephemeral("Run this in a server channel.");
      const what = (opt(i, "what") ?? "all") as Topic | "all";
      const topics: Topic[] = what === "all" ? [...TOPICS] : [what];
      const subs = await getSubs(env);
      const existing = subs.find((s) => s.channelId === i.channel_id);
      if (existing) existing.topics = [...new Set([...existing.topics, ...topics])];
      else subs.push({ channelId: i.channel_id, guildId: i.guild_id ?? null, topics, addedAt: new Date().toISOString() });
      await env.RB.put("discord:subs", JSON.stringify(subs));
      const now = existing?.topics ?? topics;
      return ephemeral(
        `✅ This channel will get: ${now.map(topicLabel).join(", ")}.\nMake sure I can **View Channel**, **Send Messages** and **Embed Links** here. Use \`/unsubscribe\` to stop.`,
      );
    }
    case "unsubscribe": {
      const subs = await getSubs(env);
      const left = subs.filter((s) => s.channelId !== i.channel_id);
      await env.RB.put("discord:subs", JSON.stringify(left));
      return ephemeral(left.length < subs.length ? "Done. I won't post here anymore." : "This channel wasn't subscribed.");
    }
  }
  return ephemeral("Unknown command.");
}

const topicLabel = (t: Topic) =>
  ({ events: "new store events", tickets: "ticket and badge alerts", premier: "new premier events", digest: "the Monday roundup" })[t];

async function getSubs(env: DiscordEnv): Promise<Sub[]> {
  return (await env.RB.get<Sub[]>("discord:subs", "json")) ?? [];
}

// ------------------------------------------------------------------ notifications

interface Seen {
  events: string[];
  premier: string[];
  ann: string[];
  digest?: string;
}

/**
 * Posts anything new since the last run to subscribed channels and webhooks.
 * The first run only records what exists, so a fresh install doesn't flood channels.
 */
export async function notifyDiscord(env: DiscordEnv, snap: Snapshot, site: string, now = new Date()) {
  const subs = await getSubs(env);
  const hooks = (env.DISCORD_WEBHOOKS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!subs.length && !hooks.length) return;

  const stores = storeMap(snap);
  const local = upcomingLocal(snap);
  const today = now.toISOString().slice(0, 10);
  const premier = snap.premier.filter((p) => p.endDate >= today);
  const seen = await env.RB.get<Seen>("discord:seen", "json");
  const next: Seen = {
    events: local.map((e) => e.id),
    premier: premier.map((p) => p.id),
    ann: snap.announcements.slice(0, 200).map((a) => a.id),
    digest: seen?.digest,
  };

  const batches: Record<Topic, { content: string; embeds: Embed[] }[]> = { events: [], tickets: [], premier: [], digest: [] };
  if (seen) {
    const newEvents = local.filter((e) => !seen.events.includes(e.id));
    for (const group of chunk(newEvents, 10))
      batches.events.push({ content: `🗓️ **${newEvents.length} new event${newEvents.length === 1 ? "" : "s"} listed**`, embeds: group.map((e) => eventEmbed(e, stores.get(e.storeId), site)) });

    const newTickets = snap.announcements.filter((a) => a.ticket && !seen.ann.includes(a.id) && now.getTime() - Date.parse(a.publishedAt) < 2 * 86400_000);
    for (const group of chunk(newTickets, 10)) batches.tickets.push({ content: "🎟️ **Ticket alert**", embeds: group.map(announcementEmbed) });

    const newPremier = premier.filter((p) => !seen.premier.includes(p.id));
    for (const group of chunk(newPremier, 10)) batches.premier.push({ content: "🏆 **New premier event**", embeds: group.map(premierEmbed) });
  }

  // Monday roundup at 7 AM Eastern (12:00 UTC), once per week.
  const week = `${now.getUTCFullYear()}-${now.getUTCMonth()}-${now.getUTCDate()}`;
  if (now.getUTCDay() === 1 && now.getUTCHours() === 12 && seen?.digest !== week) {
    const end = now.getTime() + 7 * 86400_000;
    const list = local.filter((e) => Date.parse(e.startsAt) <= end);
    batches.digest.push({
      content: "☀️ **This week around Charleston**",
      embeds: [
        {
          title: `${list.length} Riftbound event${list.length === 1 ? "" : "s"} this week`,
          url: site,
          color: TYPE_COLORS.BRAND,
          description: list.length ? list.map((e) => eventLine(e, stores.get(e.storeId))).join("\n").slice(0, 4000) : "Quiet week. Check the site for what's next.",
        },
      ],
    });
    next.digest = week;
  }

  const send = async (target: { channelId?: string; webhook?: string }, msg: { content: string; embeds: Embed[] }) => {
    const payload = JSON.stringify({ ...msg, allowed_mentions: { parse: [] } });
    const res = target.webhook
      ? await fetch(target.webhook, { method: "POST", headers: { "content-type": "application/json" }, body: payload })
      : await fetch(`${API}/channels/${target.channelId}/messages`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bot ${env.DISCORD_BOT_TOKEN}` },
          body: payload,
        });
    if (!res.ok) console.error("discord post failed", res.status, (await res.text()).slice(0, 200));
  };

  for (const topic of TOPICS) {
    for (const msg of batches[topic]) {
      for (const sub of subs) if (sub.topics.includes(topic) && env.DISCORD_BOT_TOKEN) await send({ channelId: sub.channelId }, msg);
      for (const hook of hooks) await send({ webhook: hook }, msg);
    }
  }
  await env.RB.put("discord:seen", JSON.stringify(next));
}
