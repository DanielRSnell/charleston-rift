import type { APIRoute, GetStaticPaths } from "astro";
import { ogCards } from "@/lib/og-cards";
import { renderOg, type OgCard } from "@/lib/og";

export const getStaticPaths = (() => Object.entries(ogCards()).map(([key, card]) => ({ params: { key }, props: { card } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await renderOg((props as { card: OgCard }).card)), { headers: { "content-type": "image/jpeg" } });
