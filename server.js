/**
 * Flixora Local & Production Server (Zero-Dependency Node.js)
 * Keeps TMDB_API_KEY and Supabase credentials in server-side .env
 * so they are NEVER visible in view-source or F12 DevTools on Index.html.
 * Also provides server-side Analytics, Custom 18+ Catalog, and validated Media Uploads.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Load .env manually (zero external dependencies)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split(/\r?\n/).forEach(line => {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  });
}

const PORT = Number(process.env.PORT || 3000);
const TMDB_API_KEY = process.env.TMDB_API_KEY || '';
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';

const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ANALYTICS_FILE = path.join(DATA_DIR, 'analytics.json');
const CUSTOM18_FILE = path.join(DATA_DIR, 'custom_18.json');

function readJsonFile(file, fallback) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch { }
  return fallback;
}
function writeJsonFile(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.vtt': 'text/vtt; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.aac': 'audio/aac'
};

const ALLOWED_UPLOAD_EXTS = new Set(['.mp4', '.webm', '.jpg', '.jpeg', '.png', '.webp', '.vtt', '.srt', '.mp3', '.aac']);
const MAX_UPLOAD_BYTES = 150 * 1024 * 1024; // 150 MB
const BLOCKED_FILES = new Set(['.env', 'server.js', '.gitignore']);

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function readBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function verifySupabaseAdmin(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || !SUPABASE_URL || !SUPABASE_ANON_KEY) return false;
  try {
    const uRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
    });
    if (!uRes.ok) return false;
    const user = await uRes.json();
    if (!user?.id) return false;
    const aRes = await fetch(`${SUPABASE_URL}/rest/v1/admin_users?select=user_id&user_id=eq.${encodeURIComponent(user.id)}`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
    });
    if (!aRes.ok) return false;
    const rows = await aRes.json();
    return Array.isArray(rows) && rows.length > 0;
  } catch {
    return false;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    // 1. Server-side TMDB Proxy
    if (pathname === '/api/tmdb') {
      const ep = reqUrl.searchParams.get('ep') || '';
      if (!ep.startsWith('/')) return sendJson(res, 400, { error: 'Invalid endpoint' });
      if (!TMDB_API_KEY) return sendJson(res, 500, { error: 'TMDB_API_KEY not configured on server' });
      const sep = ep.includes('?') ? '&' : '?';
      const upstream = `https://api.themoviedb.org/3${ep}${sep}api_key=${encodeURIComponent(TMDB_API_KEY)}`;
      const r = await fetch(upstream);
      const text = await r.text();
      res.writeHead(r.status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(text);
      return;
    }

    // 2. Server-side Public Settings Proxy
    if (pathname === '/api/public-settings') {
      if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
        return sendJson(res, 200, { variants: [], settings: [] });
      }
      const headers = { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` };
      const [vRes, sRes] = await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/hero_trailer_variants?select=tmdb_id,media_type,title,lang_code,lang_label,youtube_video_id,is_active&is_active=eq.true`, { headers }),
        fetch(`${SUPABASE_URL}/rest/v1/app_settings?select=setting_key,setting_value`, { headers })
      ]);
      const variants = vRes.ok ? await vRes.json() : [];
      const settings = sRes.ok ? await sRes.json() : [];
      return sendJson(res, 200, { variants, settings });
    }

    // 3. Analytics Endpoints (Total Visits, Clicks, Impressions, 18+ Visits, Searches)
    if (pathname === '/api/analytics' && req.method === 'GET') {
      const isAdmin = await verifySupabaseAdmin(req);
      if (!isAdmin) return sendJson(res, 403, { error: 'Admin authorization required' });
      const data = readJsonFile(ANALYTICS_FILE, { visits: 0, clicks: 0, impressions: 0, adult18Visits: 0, searches: 0, recentEvents: [] });
      return sendJson(res, 200, data);
    }

    if (pathname === '/api/analytics/event' && req.method === 'POST') {
      const buf = await readBody(req, 16 * 1024);
      let body = {};
      try { body = JSON.parse(buf.toString('utf8')); } catch { }
      const data = readJsonFile(ANALYTICS_FILE, { visits: 0, clicks: 0, impressions: 0, adult18Visits: 0, searches: 0, recentEvents: [] });
      const ev = String(body.type || '');
      if (ev === 'visit') data.visits++;
      else if (ev === 'click') data.clicks++;
      else if (ev === 'impression') data.impressions += Math.max(1, Math.min(50, Number(body.count || 1)));
      else if (ev === 'adult18') data.adult18Visits++;
      else if (ev === 'search') data.searches++;
      if (ev) {
        data.recentEvents.unshift({ type: ev, label: String(body.label || '').slice(0, 80), ts: new Date().toISOString() });
        if (data.recentEvents.length > 40) data.recentEvents.length = 40;
        writeJsonFile(ANALYTICS_FILE, data);
      }
      return sendJson(res, 200, { ok: true });
    }

    // 4. Custom 18+ Catalog Endpoints
    if (pathname === '/api/custom-18' && req.method === 'GET') {
      const items = readJsonFile(CUSTOM18_FILE, []);
      return sendJson(res, 200, { items });
    }

    if (pathname === '/api/admin/custom-18' && req.method === 'POST') {
      const isAdmin = await verifySupabaseAdmin(req);
      if (!isAdmin) return sendJson(res, 403, { error: 'Admin authorization required' });
      const buf = await readBody(req, 512 * 1024);
      const item = JSON.parse(buf.toString('utf8'));
      if (!item?.title) return sendJson(res, 400, { error: 'Title is required' });
      const items = readJsonFile(CUSTOM18_FILE, []);
      const entry = {
        id: item.id || `c18_${Date.now()}`,
        title: String(item.title).slice(0, 160),
        tagline: String(item.tagline || '').slice(0, 200),
        year: String(item.year || new Date().getFullYear()).slice(0, 10),
        runtime: String(item.runtime || '').slice(0, 30),
        ageRating: String(item.ageRating || '18+').slice(0, 20),
        language: String(item.language || 'Hindi').slice(0, 40),
        genres: Array.isArray(item.genres) ? item.genres.slice(0, 8) : [],
        overview: String(item.overview || '').slice(0, 2000),
        cast: String(item.cast || '').slice(0, 400),
        posterUrl: String(item.posterUrl || '').slice(0, 500),
        backdropUrl: String(item.backdropUrl || '').slice(0, 500),
        videoUrl: String(item.videoUrl || '').slice(0, 500),
        subtitles: Array.isArray(item.subtitles) ? item.subtitles.slice(0, 6) : [],
        audioTracks: Array.isArray(item.audioTracks) ? item.audioTracks.slice(0, 6) : [],
        showIn18Page: item.showIn18Page !== false,
        showInSearch: item.showInSearch !== false,
        rightsVerified: Boolean(item.rightsVerified),
        createdAt: new Date().toISOString()
      };
      items.unshift(entry);
      writeJsonFile(CUSTOM18_FILE, items);
      return sendJson(res, 200, { ok: true, item: entry });
    }

    if (pathname === '/api/admin/custom-18' && req.method === 'DELETE') {
      const isAdmin = await verifySupabaseAdmin(req);
      if (!isAdmin) return sendJson(res, 403, { error: 'Admin authorization required' });
      const id = reqUrl.searchParams.get('id') || '';
      const items = readJsonFile(CUSTOM18_FILE, []).filter(x => x.id !== id);
      writeJsonFile(CUSTOM18_FILE, items);
      return sendJson(res, 200, { ok: true });
    }

    // 5. Validated Local Media Upload (Admin Only)
    if (pathname === '/api/admin/upload' && req.method === 'POST') {
      const isAdmin = await verifySupabaseAdmin(req);
      if (!isAdmin) return sendJson(res, 403, { error: 'Admin authorization required' });
      const rawName = String(req.headers['x-file-name'] || 'upload.bin');
      const ext = path.extname(rawName).toLowerCase();
      if (!ALLOWED_UPLOAD_EXTS.has(ext)) {
        return sendJson(res, 400, { error: `Unsupported file extension: ${ext}` });
      }
      const buf = await readBody(req, MAX_UPLOAD_BYTES);
      if (!buf.length) return sendJson(res, 400, { error: 'Empty file' });
      const safeName = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, safeName), buf);
      return sendJson(res, 200, { ok: true, url: `/uploads/${safeName}` });
    }

    // 6. Static File Serving (with Range support for uploaded MP4/WebM streaming)
    const rel = pathname === '/' ? 'Index.html' : pathname.replace(/^\/+/, '');
    const baseName = path.basename(rel);
    if (BLOCKED_FILES.has(baseName) || rel.includes('..') || rel.startsWith('_backup_original/') || rel.startsWith('supabase/') || rel.startsWith('data/')) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }

    const fullPath = path.join(__dirname, rel);
    if (!fullPath.startsWith(__dirname) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }

    const stat = fs.statSync(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME[ext] || 'application/octet-stream';

    if (req.headers.range && (ext === '.mp4' || ext === '.webm' || ext === '.mp3' || ext === '.aac')) {
      const parts = req.headers.range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': contentType
      });
      fs.createReadStream(fullPath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': stat.size });
    fs.createReadStream(fullPath).pipe(res);
  } catch (err) {
    sendJson(res, 500, { error: err?.message || 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log(`Flixora server running at http://localhost:${PORT}`);
});
