export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const tmdbKey = process.env.TMDB_API_KEY || '';
  if (!tmdbKey) return res.status(500).json({ error: 'TMDB_API_KEY not configured' });

  const ep = String(req.query.ep || '');
  if (!ep.startsWith('/')) return res.status(400).json({ error: 'Invalid endpoint' });

  const sep = ep.includes('?') ? '&' : '?';
  const upstream = `https://api.themoviedb.org/3${ep}${sep}api_key=${encodeURIComponent(tmdbKey)}`;
  const r = await fetch(upstream);
  const text = await r.text();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(r.status).send(text);
}
