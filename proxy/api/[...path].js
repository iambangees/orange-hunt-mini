// Edge proxy: forwards /api/* to the Cloudflare Worker.
// Exists because some mobile networks intermittently fail to reach
// *.workers.dev from Telegram's WebView; vercel.app routes fine.
export const config = { runtime: "edge" };

const UPSTREAM = "https://orange-hunt-bot.iambangees.workers.dev";

export default async function handler(req) {
  const url = new URL(req.url);
  const target = UPSTREAM + url.pathname + url.search;
  const init = { method: req.method, headers: {} };
  const ct = req.headers.get("content-type");
  if (ct) init.headers["content-type"] = ct;
  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = await req.text();
  }
  const res = await fetch(target, init);
  const body = await res.text();
  return new Response(body, {
    status: res.status,
    headers: {
      "content-type": res.headers.get("content-type") || "application/json",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "Content-Type"
    }
  });
}
