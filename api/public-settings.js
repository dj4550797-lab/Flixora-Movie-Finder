export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');

  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_ANON_KEY || '';
  if (!url || !key) return res.status(200).json({ variants: [], settings: [] });

  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const [vRes, sRes] = await Promise.all([
    fetch(`${url}/rest/v1/hero_trailer_variants?select=tmdb_id,media_type,title,lang_code,lang_label,youtube_video_id,is_active&is_active=eq.true`, { headers }),
    fetch(`${url}/rest/v1/app_settings?select=setting_key,setting_value`, { headers })
  ]);
  const variants = vRes.ok ? await vRes.json() : [];
  const settings = sRes.ok ? await sRes.json() : [];
  return res.status(200).json({ variants, settings });
}
