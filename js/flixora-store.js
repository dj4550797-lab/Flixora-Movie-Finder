/**
 * FlixoraStore — Supabase Integration, Security Helpers, Monetization & Restricted Content Store
 * Preserves all existing TMDB/YouTube functionality when Supabase is not yet configured.
 */
window.FlixoraStore = (() => {
  const LOCAL_CFG_KEY = 'fx_supabase_public_cfg';
  const LOCAL_DEMO_CACHE_KEY = 'fx_store_cache_v1';

  let sbClient = null;
  let currentUser = null;
  let currentAccessToken = '';
  let isAdminUser = false;

  // Client-side rate limiter (complements Supabase server-side rate limits & RLS)
  const rateBuckets = new Map();
  function checkRateLimit(action, maxHits = 10, windowMs = 60000) {
    const now = Date.now();
    const hits = (rateBuckets.get(action) || []).filter(t => now - t < windowMs);
    if (hits.length >= maxHits) {
      return { ok: false, retryAfterSec: Math.ceil((windowMs - (now - hits[0])) / 1000) };
    }
    hits.push(now);
    rateBuckets.set(action, hits);
    return { ok: true };
  }

  // Strict input sanitizers / validators
  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isValidYtId(id) {
    return /^[A-Za-z0-9_-]{6,20}$/.test(String(id || '').trim());
  }

  function isValidLangCode(code) {
    return /^[a-z]{2,5}$/.test(String(code || '').trim().toLowerCase());
  }

  function isValidPublisherId(pubId) {
    if (!pubId) return false;
    return /^ca-pub-\d{10,20}$/.test(String(pubId).trim());
  }

  function isValidAdUnitId(unitId) {
    if (!unitId) return false;
    return /^\d{8,14}$/.test(String(unitId).trim());
  }

  function validateUploadFile(file, { maxBytes = 20 * 1024 * 1024, allowedTypes = ['video/mp4', 'video/webm', 'image/jpeg', 'image/png', 'image/webp'] } = {}) {
    if (!file) return { ok: false, error: 'No file selected.' };
    if (!allowedTypes.includes(file.type)) {
      return { ok: false, error: `Unsupported file type: ${file.type || 'unknown'}` };
    }
    if (file.size <= 0 || file.size > maxBytes) {
      return { ok: false, error: `File size must be between 1 byte and ${Math.round(maxBytes / (1024 * 1024))} MB.` };
    }
    return { ok: true };
  }

  // Default state
  const defaultState = () => ({
    heroVariants: {}, // key: `${mediaType}:${tmdbId}` -> [{ lang_code, lang_label, youtube_video_id, is_active, title }]
    adsense: {
      enabled: false,
      publisherId: '',
      autoAds: false,
      adUnitIds: { homepage: '', movieDetails: '', searchResults: '' },
      placements: { homepage: false, movieDetails: false, searchResults: false, desktop: true, mobile: true },
      excludedPages: ['restricted_18_plus', 'admin_panel', 'login_modal'],
      excludedAreas: ['hero_player', 'watch_me_modal', 'restricted_section'],
      adsterra: {
        enabled: true,
        popunderUrl: 'https://aarems.org/1/6b072404fbb88f3cbfb99b1ed7ddbd4d',
        socialBarUrl: 'https://bancadeltempoidea.org/14/124383b07abae4730ad6836ca16eb100',
        adultUrl: '',
        bannerHtml: '',
        adultBannerHtml: ''
      }
    },
    restricted: {
      publishingEnabled: false,
      ageRating: '18+ / A-Rated',
      legalReviewCompleted: false,
      ageVerificationGateReady: false,
      advisoryMetadata: {
        title: 'Restricted 18+ Vault (Compliance Placeholder)',
        summary: 'Access-controlled area. Publishing remains disabled until lawful distribution rights, reliable age verification, and legal compliance review are verified by an administrator.',
        contentWarnings: ['Adults Only (18+)', 'Compliance Lock Active']
      }
    },
    adLogs: [],
    auditLogs: []
  });

  let state = defaultState();

  function getSupabaseConfig() {
    const fileCfg = window.FLIXORA_SUPABASE_CONFIG || {};
    if (fileCfg.url && fileCfg.anonKey) return { url: fileCfg.url.trim(), anonKey: fileCfg.anonKey.trim() };
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_CFG_KEY) || 'null');
      if (saved?.url && saved?.anonKey) return { url: saved.url.trim(), anonKey: saved.anonKey.trim() };
    } catch {}
    return { url: '', anonKey: '' };
  }

  function savePublicSupabaseConfig(url, anonKey) {
    const cleanUrl = String(url || '').trim();
    const cleanKey = String(anonKey || '').trim();
    if (cleanUrl && !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cleanUrl)) {
      return { ok: false, error: 'Invalid Supabase URL format (expected https://<project>.supabase.co).' };
    }
    if (cleanKey && cleanKey.length < 20) {
      return { ok: false, error: 'Invalid Supabase anon key.' };
    }
    if (!cleanUrl || !cleanKey) {
      localStorage.removeItem(LOCAL_CFG_KEY);
      sbClient = null;
      currentUser = null;
      isAdminUser = false;
      return { ok: true, cleared: true };
    }
    localStorage.setItem(LOCAL_CFG_KEY, JSON.stringify({ url: cleanUrl, anonKey: cleanKey }));
    return { ok: true };
  }

  function isSupabaseConfigured() {
    const cfg = getSupabaseConfig();
    return Boolean(cfg.url && cfg.anonKey && window.supabase?.createClient);
  }

  async function init() {
    // Load local read-cache first so UI is instant
    try {
      const cached = JSON.parse(localStorage.getItem(LOCAL_DEMO_CACHE_KEY) || 'null');
      if (cached) {
        state = {
          ...defaultState(),
          ...cached,
          adsense: { ...defaultState().adsense, ...(cached.adsense || {}) },
          restricted: { ...defaultState().restricted, ...(cached.restricted || {}) }
        };
      }
    } catch {}

    const cfg = getSupabaseConfig();
    if (cfg.url && cfg.anonKey && window.supabase?.createClient) {
      try {
        sbClient = window.supabase.createClient(cfg.url, cfg.anonKey);
        const { data: { session } } = await sbClient.auth.getSession();
        currentUser = session?.user || null;
        currentAccessToken = session?.access_token || '';
        if (currentUser) {
          await refreshAdminStatus();
        }
        await syncFromSupabase();
      } catch (err) {
        logAdEvent('warn', `Supabase init fallback: ${err?.message || 'Unknown error'}`);
      }
    } else if (typeof fetch === 'function') {
      try {
        let payload = null;
        const res = await fetch('/api/public-settings').catch(() => null);
        if (res && res.ok) {
          payload = await res.json();
        } else {
          // GitHub Pages / static fallback using public publishable anon key (RLS read-only)
          const sbUrl = 'https://comxecntwlntgvjbvkjs.supabase.co';
          const sbPub = 'sb_publishable__5xCvJeJren5zsyR33SkJQ_fYwAZIbX';
          const hdrs = { apikey: sbPub, Authorization: `Bearer ${sbPub}` };
          const [vR, sR] = await Promise.all([
            fetch(`${sbUrl}/rest/v1/hero_trailer_variants?select=tmdb_id,media_type,title,lang_code,lang_label,youtube_video_id,is_active&is_active=eq.true`, { headers: hdrs }),
            fetch(`${sbUrl}/rest/v1/app_settings?select=setting_key,setting_value`, { headers: hdrs })
          ]);
          payload = {
            variants: vR.ok ? await vR.json() : [],
            settings: sR.ok ? await sR.json() : []
          };
        }
        if (payload) {
          if (Array.isArray(payload.variants)) {
            const map = {};
            payload.variants.forEach(row => {
              const k = `${row.media_type}:${row.tmdb_id}`;
              if (!map[k]) map[k] = [];
              map[k].push(row);
            });
            state.heroVariants = map;
          }
          if (Array.isArray(payload.settings)) {
            payload.settings.forEach(row => {
              if (row.setting_key === 'monetization_adsense' && row.setting_value) {
                state.adsense = { ...defaultState().adsense, ...row.setting_value };
              }
              if (row.setting_key === 'restricted_content_config' && row.setting_value) {
                state.restricted = { ...defaultState().restricted, ...row.setting_value };
              }
            });
          }
          persistCache();
        }
      } catch {}
    }
    return getPublicStatus();
  }

  async function refreshAdminStatus() {
    if (!sbClient || !currentUser) {
      isAdminUser = false;
      return false;
    }
    try {
      const { data, error } = await sbClient
        .from('admin_users')
        .select('user_id, role')
        .eq('user_id', currentUser.id)
        .maybeSingle();
      isAdminUser = Boolean(!error && data?.user_id);
      return isAdminUser;
    } catch {
      isAdminUser = false;
      return false;
    }
  }

  async function syncFromSupabase() {
    if (!sbClient) return;
    try {
      const [variantsRes, settingsRes] = await Promise.all([
        sbClient.from('hero_trailer_variants').select('tmdb_id, media_type, title, lang_code, lang_label, youtube_video_id, is_active'),
        sbClient.from('app_settings').select('setting_key, setting_value')
      ]);

      if (!variantsRes.error && Array.isArray(variantsRes.data)) {
        const map = {};
        variantsRes.data.forEach(row => {
          const k = `${row.media_type}:${row.tmdb_id}`;
          if (!map[k]) map[k] = [];
          map[k].push(row);
        });
        state.heroVariants = map;
      }

      if (!settingsRes.error && Array.isArray(settingsRes.data)) {
        settingsRes.data.forEach(row => {
          if (row.setting_key === 'monetization_adsense' && row.setting_value) {
            state.adsense = { ...defaultState().adsense, ...row.setting_value };
          }
          if (row.setting_key === 'restricted_content_config' && row.setting_value) {
            state.restricted = { ...defaultState().restricted, ...row.setting_value };
          }
        });
      }
      persistCache();
    } catch (err) {
      logAdEvent('warn', `Supabase sync error: ${err?.message || 'Read failed'}`);
    }
  }

  function persistCache() {
    try {
      localStorage.setItem(LOCAL_DEMO_CACHE_KEY, JSON.stringify({
        heroVariants: state.heroVariants,
        adsense: state.adsense,
        restricted: state.restricted
      }));
    } catch {}
  }

  function getPublicStatus() {
    return {
      supabaseConfigured: isSupabaseConfigured(),
      authenticated: Boolean(currentUser),
      isAdmin: isAdminUser,
      userEmail: currentUser?.email || ''
    };
  }

  async function signIn(email, password) {
    const rl = checkRateLimit('login', 5, 60000);
    if (!rl.ok) {
      return { ok: false, error: `Too many login attempts. Please wait ${rl.retryAfterSec}s.` };
    }
    const cleanEmail = String(email || '').trim();
    if (!cleanEmail || !password) {
      return { ok: false, error: 'Email and password are required.' };
    }
    if (!sbClient) {
      return { ok: false, error: 'Supabase is not configured. Configure Supabase URL & Anon Key first.' };
    }
    const { data, error } = await sbClient.auth.signInWithPassword({
      email: cleanEmail,
      password: String(password)
    });
    if (error) {
      return { ok: false, error: error.message || 'Invalid credentials.' };
    }
    currentUser = data.user;
    currentAccessToken = data.session?.access_token || '';
    const adminOk = await refreshAdminStatus();
    if (!adminOk) {
      await sbClient.auth.signOut();
      currentUser = null;
      isAdminUser = false;
      return { ok: false, error: 'Access denied: account is not authorized in server admin_users.' };
    }
    await recordAudit('admin_login', 'auth', { email: cleanEmail });
    await syncFromSupabase();
    return { ok: true, user: currentUser };
  }

  async function signOut() {
    if (sbClient) {
      try {
        if (isAdminUser) await recordAudit('admin_logout', 'auth', {});
        await sbClient.auth.signOut();
      } catch {}
    }
    currentUser = null;
    currentAccessToken = '';
    isAdminUser = false;
    return { ok: true };
  }

  function requireServerAdmin() {
    if (!sbClient || !currentUser || !isAdminUser) {
      return { ok: false, error: 'Server-side admin authentication via Supabase is required.' };
    }
    return { ok: true };
  }

  async function recordAudit(action, targetResource, details = {}) {
    if (!sbClient || !currentUser || !isAdminUser) return;
    try {
      await sbClient.from('admin_audit_logs').insert({
        actor_user_id: currentUser.id,
        actor_email: currentUser.email || '',
        action,
        target_resource: targetResource,
        details
      });
    } catch {}
  }

  async function fetchAuditLogs(limit = 25) {
    const auth = requireServerAdmin();
    if (!auth.ok) return { ok: false, error: auth.error, logs: [] };
    const { data, error } = await sbClient
      .from('admin_audit_logs')
      .select('id, actor_email, action, target_resource, details, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return { ok: false, error: error.message, logs: [] };
    state.auditLogs = data || [];
    return { ok: true, logs: state.auditLogs };
  }

  // Hero Audio Language Variants
  function getHeroAudioVariants(tmdbId, mediaType) {
    const key = `${mediaType}:${tmdbId}`;
    return (state.heroVariants[key] || []).filter(v => v.is_active !== false && isValidYtId(v.youtube_video_id));
  }

  function getAllHeroVariantsList() {
    const out = [];
    Object.values(state.heroVariants).forEach(arr => {
      arr.forEach(item => out.push(item));
    });
    return out;
  }

  async function saveHeroAudioVariant({ tmdbId, mediaType, title, langCode, langLabel, youtubeVideoId }) {
    const auth = requireServerAdmin();
    if (!auth.ok) return auth;
    const rl = checkRateLimit('admin_write', 20, 60000);
    if (!rl.ok) return { ok: false, error: `Rate limit reached. Retry in ${rl.retryAfterSec}s.` };

    const cleanId = Number(tmdbId);
    const cleanType = mediaType === 'tv' ? 'tv' : 'movie';
    const cleanCode = String(langCode || '').trim().toLowerCase();
    const cleanLabel = String(langLabel || '').trim();
    const cleanYt = String(youtubeVideoId || '').trim();

    if (!Number.isInteger(cleanId) || cleanId <= 0) return { ok: false, error: 'Valid numeric TMDB ID is required.' };
    if (!isValidLangCode(cleanCode)) return { ok: false, error: 'Language code must be 2–5 lowercase letters (e.g. en, hi, ko).' };
    if (!cleanLabel) return { ok: false, error: 'Language display label is required.' };
    if (!isValidYtId(cleanYt)) return { ok: false, error: 'Valid YouTube video ID is required (6–20 chars).' };

    const payload = {
      tmdb_id: cleanId,
      media_type: cleanType,
      title: String(title || '').slice(0, 180),
      lang_code: cleanCode,
      lang_label: cleanLabel.slice(0, 40),
      youtube_video_id: cleanYt,
      is_active: true,
      updated_by: currentUser.id,
      updated_at: new Date().toISOString()
    };

    const { error } = await sbClient
      .from('hero_trailer_variants')
      .upsert(payload, { onConflict: 'tmdb_id,media_type,lang_code' });

    if (error) return { ok: false, error: error.message };
    await recordAudit('upsert_hero_variant', `${cleanType}:${cleanId}`, { lang_code: cleanCode, youtube_video_id: cleanYt });
    await syncFromSupabase();
    return { ok: true };
  }

  async function deleteHeroAudioVariant(tmdbId, mediaType, langCode) {
    const auth = requireServerAdmin();
    if (!auth.ok) return auth;
    const { error } = await sbClient
      .from('hero_trailer_variants')
      .delete()
      .eq('tmdb_id', Number(tmdbId))
      .eq('media_type', mediaType)
      .eq('lang_code', langCode);
    if (error) return { ok: false, error: error.message };
    await recordAudit('delete_hero_variant', `${mediaType}:${tmdbId}`, { lang_code: langCode });
    await syncFromSupabase();
    return { ok: true };
  }

  // Monetization / AdSense
  function getAdSenseConfig() {
    return state.adsense;
  }

  function validateAdSenseConfig(cfg) {
    const errors = [];
    if (!cfg) return { valid: false, errors: ['Missing configuration.'] };
    if (cfg.enabled) {
      if (!isValidPublisherId(cfg.publisherId)) {
        errors.push('Valid Google AdSense Publisher ID (ca-pub-XXXXXXXXXXXXXXXX) is required.');
      }
      const anyManual = cfg.placements?.homepage || cfg.placements?.movieDetails || cfg.placements?.searchResults;
      if (!cfg.autoAds && !anyManual) {
        errors.push('Enable Auto Ads or at least one manual ad placement.');
      }
      if (cfg.placements?.homepage && !isValidAdUnitId(cfg.adUnitIds?.homepage)) {
        errors.push('Homepage placement enabled but Homepage Ad Unit ID is missing or invalid.');
      }
      if (cfg.placements?.movieDetails && !isValidAdUnitId(cfg.adUnitIds?.movieDetails)) {
        errors.push('Movie Details placement enabled but Movie Details Ad Unit ID is missing or invalid.');
      }
      if (cfg.placements?.searchResults && !isValidAdUnitId(cfg.adUnitIds?.searchResults)) {
        errors.push('Search Results placement enabled but Search Results Ad Unit ID is missing or invalid.');
      }
    }
    return { valid: errors.length === 0, errors };
  }

  async function saveAdSenseConfig(nextCfg) {
    const auth = requireServerAdmin();
    if (!auth.ok) return auth;
    const rl = checkRateLimit('admin_write', 20, 60000);
    if (!rl.ok) return { ok: false, error: `Rate limit reached. Retry in ${rl.retryAfterSec}s.` };

    const validation = validateAdSenseConfig(nextCfg);
    if (!validation.valid) {
      return { ok: false, error: validation.errors.join(' ') };
    }

    // Enforce mandatory policy exclusions
    const sanitized = {
      enabled: Boolean(nextCfg.enabled),
      publisherId: String(nextCfg.publisherId || '').trim(),
      autoAds: Boolean(nextCfg.autoAds),
      adUnitIds: {
        homepage: String(nextCfg.adUnitIds?.homepage || '').trim(),
        movieDetails: String(nextCfg.adUnitIds?.movieDetails || '').trim(),
        searchResults: String(nextCfg.adUnitIds?.searchResults || '').trim()
      },
      placements: {
        homepage: Boolean(nextCfg.placements?.homepage),
        movieDetails: Boolean(nextCfg.placements?.movieDetails),
        searchResults: Boolean(nextCfg.placements?.searchResults),
        desktop: nextCfg.placements?.desktop !== false,
        mobile: nextCfg.placements?.mobile !== false
      },
      excludedPages: Array.from(new Set([...(nextCfg.excludedPages || []), 'restricted_18_plus', 'admin_panel', 'login_modal'])),
      excludedAreas: Array.from(new Set([...(nextCfg.excludedAreas || []), 'hero_player', 'watch_me_modal', 'restricted_section'])),
      adsterra: {
        enabled: nextCfg.adsterra?.enabled !== false,
        popunderUrl: String(nextCfg.adsterra?.popunderUrl || '').trim().slice(0, 300),
        socialBarUrl: String(nextCfg.adsterra?.socialBarUrl || '').trim().slice(0, 300),
        adultUrl: String(nextCfg.adsterra?.adultUrl || '').trim().slice(0, 300),
        bannerHtml: String(nextCfg.adsterra?.bannerHtml || '').trim().slice(0, 4000),
        adultBannerHtml: String(nextCfg.adsterra?.adultBannerHtml || '').trim().slice(0, 4000)
      }
    };

    const { error } = await sbClient
      .from('app_settings')
      .upsert({
        setting_key: 'monetization_adsense',
        setting_value: sanitized,
        updated_by: currentUser.id,
        updated_at: new Date().toISOString()
      }, { onConflict: 'setting_key' });

    if (error) return { ok: false, error: error.message };
    await recordAudit('update_adsense_config', 'monetization_adsense', { enabled: sanitized.enabled, autoAds: sanitized.autoAds });
    state.adsense = sanitized;
    persistCache();
    logAdEvent('info', 'AdSense configuration saved to Supabase.');
    return { ok: true };
  }

  function logAdEvent(level, message) {
    state.adLogs.unshift({ ts: new Date().toISOString(), level, message });
    if (state.adLogs.length > 30) state.adLogs.length = 30;
  }

  function getAdLogs() {
    return state.adLogs;
  }

  // Restricted 18+ Compliance Placeholder
  function getRestrictedConfig() {
    return state.restricted;
  }

  async function saveRestrictedConfig(nextCfg) {
    const auth = requireServerAdmin();
    if (!auth.ok) return auth;
    const rl = checkRateLimit('admin_write', 20, 60000);
    if (!rl.ok) return { ok: false, error: `Rate limit reached. Retry in ${rl.retryAfterSec}s.` };

    const legalOk = Boolean(nextCfg.legalReviewCompleted);
    const ageGateOk = Boolean(nextCfg.ageVerificationGateReady);
    // Publishing remains disabled unless both compliance gates are verified
    const canPublish = Boolean(nextCfg.publishingEnabled && legalOk && ageGateOk);

    const sanitized = {
      publishingEnabled: canPublish,
      ageRating: String(nextCfg.ageRating || '18+ / A-Rated').slice(0, 32),
      legalReviewCompleted: legalOk,
      ageVerificationGateReady: ageGateOk,
      advisoryMetadata: {
        title: String(nextCfg.advisoryMetadata?.title || 'Restricted 18+ Vault (Compliance Placeholder)').slice(0, 120),
        summary: String(nextCfg.advisoryMetadata?.summary || '').slice(0, 500),
        contentWarnings: Array.isArray(nextCfg.advisoryMetadata?.contentWarnings)
          ? nextCfg.advisoryMetadata.contentWarnings.map(w => String(w).trim().slice(0, 40)).filter(Boolean)
          : ['Adults Only (18+)']
      }
    };

    const { error } = await sbClient
      .from('app_settings')
      .upsert({
        setting_key: 'restricted_content_config',
        setting_value: sanitized,
        updated_by: currentUser.id,
        updated_at: new Date().toISOString()
      }, { onConflict: 'setting_key' });

    if (error) return { ok: false, error: error.message };
    await recordAudit('update_restricted_config', 'restricted_content_config', {
      publishingEnabled: sanitized.publishingEnabled,
      legalReviewCompleted: legalOk,
      ageVerificationGateReady: ageGateOk
    });
    state.restricted = sanitized;
    persistCache();
    return { ok: true, publishingEnabled: canPublish };
  }

  return {
    init,
    getAccessToken: () => currentAccessToken,
    escHtml,
    isValidYtId,
    isValidLangCode,
    isValidPublisherId,
    isValidAdUnitId,
    validateUploadFile,
    getSupabaseConfig,
    savePublicSupabaseConfig,
    isSupabaseConfigured,
    getPublicStatus,
    signIn,
    signOut,
    fetchAuditLogs,
    getHeroAudioVariants,
    getAllHeroVariantsList,
    saveHeroAudioVariant,
    deleteHeroAudioVariant,
    getAdSenseConfig,
    validateAdSenseConfig,
    saveAdSenseConfig,
    logAdEvent,
    getAdLogs,
    getRestrictedConfig,
    saveRestrictedConfig
  };
})();
