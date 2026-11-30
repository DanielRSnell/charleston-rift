// Open Graph card renderer (1200x630 PNG). Runs at build time in Node via src/pages/og/[...key].png.ts.
import fs from "node:fs";
import path from "node:path";
import satori from "satori";
import sharp from "sharp";
import { Resvg } from "@resvg/resvg-js";

export type OgArt = "hero" | "premier" | "crier" | "footer";
export interface OgCard {
  eyebrow: string;
  /** Hex accent for the eyebrow dot and bottom bar. */
  accent: string;
  title: string;
  subtitle?: string;
  chips?: string[];
  art: OgArt;
}

const W = 1200;
const H = 630;
const ART_W = 720;
const BG = "#0f1220";
const INK = "#f3efe6";
const MUTED = "#a9a7b8";
const GOLD = "#f3cf6b";

const root = process.cwd();
const font = (pkg: string, file: string) => fs.readFileSync(path.join(root, "node_modules/@fontsource", pkg, "files", file));
let fonts: Parameters<typeof satori>[1]["fonts"] | undefined;
const getFonts = () =>
  (fonts ??= [
    { name: "Geist", data: font("geist", "geist-latin-400-normal.woff"), weight: 400, style: "normal" },
    { name: "Geist", data: font("geist", "geist-latin-600-normal.woff"), weight: 600, style: "normal" },
    { name: "Geist", data: font("geist", "geist-latin-700-normal.woff"), weight: 700, style: "normal" },
    { name: "Caveat", data: font("caveat", "caveat-latin-700-normal.woff"), weight: 700, style: "normal" },
  ]);

const artCache = new Map<OgArt, Promise<string>>();
const artFile: Record<OgArt, string> = { hero: "hero.webp", premier: "premier.webp", crier: "crier.webp", footer: "footer.webp" };
// Where the monster sits in each piece, so the crop keeps him in frame.
const artFocus: Record<OgArt, string> = { hero: "right", premier: "centre", crier: "centre", footer: "centre" };
function art(a: OgArt) {
  if (!artCache.has(a)) {
    artCache.set(
      a,
      sharp(path.join(root, "public/art", artFile[a]))
        .resize(ART_W, H, { fit: "cover", position: artFocus[a] })
        .jpeg({ quality: 82 })
        .toBuffer()
        .then((b) => `data:image/jpeg;base64,${b.toString("base64")}`),
    );
  }
  return artCache.get(a)!;
}

const LOGO = `data:image/svg+xml;base64,${Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6dc8a"/><stop offset="1" stop-color="#d98a2b"/></linearGradient></defs><rect width="32" height="32" rx="8" fill="#232a55"/><path d="M15.5 6.5a9.5 9.5 0 1 0 8 14.6A7.6 7.6 0 1 1 15.5 6.5Z" fill="url(#g)"/><path d="M22.5 7.5 25 10l-2.5 2.5L20 10Z" fill="url(#g)"/></svg>`,
).toString("base64")}`;

export async function renderOg(card: OgCard): Promise<Buffer> {
  const titleSize = card.title.length > 52 ? 54 : card.title.length > 34 ? 62 : 72;
  const svg = await satori(
    <div style={{ width: W, height: H, display: "flex", position: "relative", background: BG, fontFamily: "Geist", color: INK }}>
      <img src={await art(card.art)} width={ART_W} height={H} style={{ position: "absolute", right: 0, top: 0, width: ART_W, height: H, objectFit: "cover" }} />
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          backgroundImage: `linear-gradient(90deg, ${BG} 0%, ${BG} 40%, rgba(15,18,32,0.88) 56%, rgba(15,18,32,0.25) 78%, rgba(15,18,32,0) 100%)`,
        }}
      />
      <div style={{ position: "absolute", left: 64, top: 56, bottom: 64, width: 700, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <img src={LOGO} width={52} height={52} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: -0.5 }}>Charleston Rift</span>
            <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: 3.5, color: MUTED, marginTop: 2 }}>RIFTBOUND · SOUTH CAROLINA</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 22, fontWeight: 600, letterSpacing: 2.5, color: card.accent }}>
            <div style={{ width: 14, height: 14, borderRadius: 7, background: card.accent }} />
            {card.eyebrow.toUpperCase()}
          </div>
          <div style={{ display: "flex", marginTop: 18, fontSize: titleSize, fontWeight: 700, lineHeight: 1.04, letterSpacing: -1.5 }}>{card.title}</div>
          {card.subtitle && <div style={{ display: "flex", marginTop: 20, fontSize: 28, lineHeight: 1.3, color: MUTED }}>{card.subtitle}</div>}
        </div>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {(card.chips ?? []).slice(0, 4).map((c) => (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                height: 46,
                padding: "0 20px",
                borderRadius: 23,
                border: "1.5px solid rgba(243,239,230,0.22)",
                background: "rgba(15,18,32,0.7)",
                fontSize: 22,
                fontWeight: 600,
              }}
            >
              {c}
            </div>
          ))}
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 10, display: "flex", background: card.accent }} />
      <div style={{ position: "absolute", right: 36, bottom: 30, display: "flex", fontFamily: "Caveat", fontSize: 30, color: GOLD }}>
        charleston rift
      </div>
    </div>,
    { width: W, height: H, fonts: getFonts() },
  );
  const png = new Resvg(svg, { fitTo: { mode: "width", value: W } }).render().asPng();
  // JPEG keeps cards around 100 KB instead of ~1 MB for painted art.
  return sharp(png).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
}
