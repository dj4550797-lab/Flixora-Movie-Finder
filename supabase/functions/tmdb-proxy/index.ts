// Supabase Edge Function: TMDB API Proxy
// Keeps TMDB_API_KEY in server-side Supabase Secrets so it is NOT visible in F12 DevTools.
// Deploy: supabase functions deploy tmdb-proxy --no-verify-jwt
// Secret: supabase secrets set TMDB_API_KEY=<your_tmdb_key>

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS });
  }

  const tmdbKey = Deno.env.get("TMDB_API_KEY");
  if (!tmdbKey) {
    return new Response(JSON.stringify({ error: "TMDB_API_KEY secret not configured" }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }

  const url = new URL(req.url);
  const ep = url.searchParams.get("ep") || "";
  if (!ep.startsWith("/")) {
    return new Response(JSON.stringify({ error: "Invalid ep parameter" }), {
      status: 400,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }

  const sep = ep.includes("?") ? "&" : "?";
  const upstream = `https://api.themoviedb.org/3${ep}${sep}api_key=${encodeURIComponent(tmdbKey)}`;
  const res = await fetch(upstream);
  const body = await res.text();

  return new Response(body, {
    status: res.status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
});
