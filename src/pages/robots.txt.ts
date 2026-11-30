import type { APIRoute } from "astro";

export const GET: APIRoute = ({ site }) =>
  new Response(
    ["User-agent: *", "Allow: /", "Disallow: /api/", "Disallow: /discord/", "", ...(site ? [`Sitemap: ${new URL("/sitemap-index.xml", site)}`] : [])].join("\n") + "\n",
    { headers: { "content-type": "text/plain; charset=utf-8" } },
  );
