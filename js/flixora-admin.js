/**
 * FlixoraAdmin — Admin Panel, Login Modal, AdSense Safe Renderer & 18+ Compliance Placeholder
 */
window.FlixoraAdmin = (() => {
  let adsenseScriptLoaded = false;
  let activeTab = 'analytics';

  const esc = s => window.FlixoraStore.escHtml(s);
  const authHeaders = () => {
    const tok = window.FlixoraStore.getAccessToken?.() || '';
    return tok ? { Authorization: `Bearer ${tok}` } : {};
  };

  async function uploadLocalAsset(file, statusEl) {
    if (!file) return '';
    if (statusEl) statusEl.textContent = `Uploading ${file.name}...`;
    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      headers: { ...authHeaders(), 'X-File-Name': file.name },
      body: file
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      if (statusEl) statusEl.textContent = `Upload failed: ${data.error || res.status}`;
      return '';
    }
    if (statusEl) statusEl.textContent = `Uploaded: ${data.url}`;
    return data.url;
  }

  function updateHeaderAuthBtn() {
    const btn = document.getElementById('headerAdminBtn');
    if (!btn) return;
    const st = window.FlixoraStore.getPublicStatus();
    if (st.isAdmin) {
      btn.textContent = 'Admin Panel';
      btn.classList.add('border-aiCyan', 'text-aiCyan');
    } else {
      btn.textContent = 'Admin Login';
      btn.classList.remove('border-aiCyan', 'text-aiCyan');
    }
  }

  function handleHeaderAdminClick() {
    const st = window.FlixoraStore.getPublicStatus();
    if (st.isAdmin) {
      openAdminPanel();
    } else {
      openLoginModal();
    }
  }

  function openLoginModal() {
    const modal = document.getElementById('loginModal');
    if (!modal) return;
    if (window.heroReady) window.heroP?.pauseVideo?.();
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    const errEl = document.getElementById('loginErrorBox');
    if (errEl) errEl.classList.add('hidden');
    window.FlixoraLogin3D?.onModalOpen();
  }

  function closeLoginModal() {
    const modal = document.getElementById('loginModal');
    if (!modal) return;
    modal.classList.add('hidden');
    document.body.style.overflow = '';
    window.FlixoraLogin3D?.onModalClose();
    if (window.heroCanAutoPlay && window.heroReady && !document.getElementById('heroSection')?.classList.contains('hidden')) {
      window.heroP?.playVideo?.();
    }
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    const email = document.getElementById('loginEmailInput')?.value?.trim() || '';
    const password = document.getElementById('loginPasswordInput')?.value || '';
    const errEl = document.getElementById('loginErrorBox');
    const submitBtn = document.getElementById('loginSubmitBtn');

    if (errEl) errEl.classList.add('hidden');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Verifying...';
    }

    const res = await window.FlixoraStore.signIn(email, password);
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In';
    }

    if (!res.ok) {
      if (errEl) {
        errEl.textContent = res.error || 'Authentication failed.';
        errEl.classList.remove('hidden');
      }
      window.FlixoraLogin3D?.onLoginError();
      return;
    }

    window.FlixoraLogin3D?.onLoginSuccess();
    setTimeout(() => {
      window.FlixoraLogin3D?.onModalClose();
      showAdminDashboard();
    }, 1150);
  }

  function showAdminDashboard(tab = activeTab) {
    const loginView = document.getElementById('adminLoginView');
    const dashView = document.getElementById('adminDashboardView');
    if (loginView) loginView.classList.add('hidden');
    if (dashView) dashView.classList.remove('hidden');
    activeTab = tab;
    renderAdminTabs();
    renderAdminBody();
  }

  function showAdminLogin() {
    const loginView = document.getElementById('adminLoginView');
    const dashView = document.getElementById('adminDashboardView');
    if (dashView) dashView.classList.add('hidden');
    if (loginView) loginView.classList.remove('hidden');
    window.FlixoraLogin3D?.onModalOpen();
  }

  function openAdminPanel(tab = activeTab) {
    const st = window.FlixoraStore.getPublicStatus();
    if (!st.isAdmin) {
      showAdminLogin();
      return;
    }
    showAdminDashboard(tab);
  }

  function closeAdminPanel() {
    const modal = document.getElementById('adminPanelModal');
    if (!modal) return;
    modal.classList.add('hidden');
    document.body.style.overflow = '';
    if (window.heroCanAutoPlay && window.heroReady && !document.getElementById('heroSection')?.classList.contains('hidden')) {
      window.heroP?.playVideo?.();
    }
  }

  function switchTab(tab) {
    activeTab = tab;
    renderAdminTabs();
    renderAdminBody();
  }

  function renderAdminTabs() {
    document.querySelectorAll('#adminTabNav button[data-admintab]').forEach(b => {
      const isActive = b.dataset.admintab === activeTab;
      b.classList.toggle('active', isActive);
    });
  }

  function renderAdminBody() {
    const body = document.getElementById('adminPanelBody');
    if (!body) return;

    if (activeTab === 'analytics') {
      body.innerHTML = `
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-base font-bold text-white">Traffic &amp; Engagement Analytics</h3>
              <p class="text-xs text-[#c4c6d0]">Live server-tracked Visits, Clicks, Impressions, 18+ Views &amp; Searches.</p>
            </div>
            <button type="button" onclick="FlixoraAdmin.switchTab('analytics')" class="m3-nav-btn px-4 py-1.5 rounded-full text-xs font-medium text-[#a8c7fa] cursor-pointer">↻ Refresh</button>
          </div>
          <div id="analyticsKpiGrid" class="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div class="bg-[#111318] rounded-2xl p-4 text-xs text-zinc-400 col-span-full">Loading live metrics...</div>
          </div>
          <div class="space-y-2">
            <h4 class="text-xs font-bold uppercase tracking-wider text-[#c4c6d0]">Recent User Activity</h4>
            <div id="analyticsEventsList" class="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar"></div>
          </div>
        </div>
      `;
      const loadAnalytics = async () => {
        const kpi = document.getElementById('analyticsKpiGrid');
        const evList = document.getElementById('analyticsEventsList');
        let data = null;
        try {
          const r = await fetch('/api/analytics', { headers: authHeaders() });
          if (r.ok) data = await r.json();
        } catch {}
        if (!data) {
          try {
            const cfg = window.FlixoraStore.getSupabaseConfig();
            const tok = window.FlixoraStore.getAccessToken() || cfg.anonKey;
            if (cfg.url && cfg.anonKey) {
              const sr = await fetch(`${cfg.url.replace(/\/+$/, '')}/rest/v1/app_settings?select=setting_value&setting_key=eq.site_analytics`, {
                headers: { apikey: cfg.anonKey, Authorization: `Bearer ${tok}` }
              });
              if (sr.ok) {
                const rows = await sr.json();
                data = rows?.[0]?.setting_value || { visits: 0, clicks: 0, impressions: 0, adult18Visits: 0, searches: 0, recentEvents: [] };
              }
            }
          } catch {}
        }
        if (!kpi || !data) {
          if (kpi) kpi.innerHTML = '<p class="text-xs text-amber-300 col-span-full">Run 002_analytics_rpc.sql in Supabase SQL Editor to enable live cloud analytics on GitHub Pages.</p>';
          return;
        }
        const cards = [
          ['Total Visits', data.visits || 0, 'text-[#a8c7fa]'],
          ['Total Clicks', data.clicks || 0, 'text-emerald-300'],
          ['Impressions', data.impressions || 0, 'text-sky-300'],
          ['18+ Page Views', data.adult18Visits || 0, 'text-rose-300'],
          ['Searches', data.searches || 0, 'text-amber-300']
        ];
        kpi.innerHTML = cards.map(c => `
          <div class="bg-[#111318] border border-white/10 rounded-2xl p-4">
            <p class="text-[11px] text-[#c4c6d0]">${c[0]}</p>
            <p class="text-2xl font-black ${c[2]} mt-1">${Number(c[1]).toLocaleString()}</p>
          </div>
        `).join('');
        if (evList) {
          evList.innerHTML = (data.recentEvents || []).length
            ? data.recentEvents.map(e => `<div class="bg-[#111318] border border-white/5 rounded-xl px-3 py-2 text-xs flex justify-between gap-2"><span><b class="text-[#a8c7fa] uppercase">${esc(e.type)}</b> • ${esc(e.label || '-')}</span><span class="text-zinc-500 font-mono text-[10px]">${esc(e.ts)}</span></div>`).join('')
            : '<p class="text-xs text-zinc-500">No events recorded yet.</p>';
        }
      };
      loadAnalytics();
      return;
    }

    if (activeTab === 'hero_audio') {
      const list = window.FlixoraStore.getAllHeroVariantsList();
      body.innerHTML = `
        <div class="space-y-5">
          <div>
            <h3 class="text-sm font-black uppercase tracking-wider text-aiCyan">Hero Audio Language Variants</h3>
            <p class="text-xs text-zinc-400 mt-1">Map language-specific YouTube trailer IDs per TMDB title. Unavailable languages remain hidden in the Hero Audio dropdown.</p>
          </div>
          <form id="heroVariantForm" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 liquid-glass rounded-2xl p-4">
            <input id="hvTmdbId" type="number" min="1" required placeholder="TMDB ID (e.g. 550)" class="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:border-aiCyan focus:outline-none">
            <select id="hvMediaType" class="bg-black/60 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:border-aiCyan focus:outline-none">
              <option value="movie">Movie</option>
              <option value="tv">TV / K-Drama / Anime</option>
            </select>
            <input id="hvTitle" type="text" placeholder="Title (optional reference)" class="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:border-aiCyan focus:outline-none">
            <input id="hvLangCode" type="text" required pattern="[a-z]{2,5}" placeholder="Lang Code (en, hi, ko)" class="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:border-aiCyan focus:outline-none">
            <input id="hvLangLabel" type="text" required placeholder="Display Name (English, Hindi, Korean)" class="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:border-aiCyan focus:outline-none">
            <input id="hvYtId" type="text" required pattern="[A-Za-z0-9_-]{6,20}" placeholder="YouTube Video ID (11 chars)" class="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:border-aiCyan focus:outline-none">
            <div class="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button type="submit" class="bg-gradient-to-r from-aiCyan to-aiBlue text-black font-black px-5 py-2 rounded-xl text-xs cursor-pointer">Save Variant</button>
            </div>
          </form>
          <div class="space-y-2">
            <h4 class="text-xs font-bold uppercase text-zinc-300">Configured Variants (${list.length})</h4>
            ${list.length ? list.map(v => `
              <div class="flex flex-wrap items-center justify-between gap-2 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs">
                <div>
                  <span class="font-bold text-white">${esc(v.title || 'TMDB #' + v.tmdb_id)}</span>
                  <span class="text-zinc-400 ml-2">(${esc(v.media_type)}:${esc(v.tmdb_id)})</span>
                  <span class="ml-2 px-2 py-0.5 rounded-full bg-aiCyan/15 text-aiCyan font-bold">${esc(v.lang_label)} [${esc(v.lang_code)}]</span>
                  <span class="ml-2 font-mono text-zinc-300">YT: ${esc(v.youtube_video_id)}</span>
                </div>
                <button type="button" onclick="FlixoraAdmin.removeHeroVariant(${Number(v.tmdb_id)}, '${esc(v.media_type)}', '${esc(v.lang_code)}')" class="text-red-400 hover:text-red-300 font-bold cursor-pointer">Delete</button>
              </div>
            `).join('') : '<p class="text-xs text-zinc-500">No custom audio trailer variants configured yet.</p>'}
          </div>
        </div>
      `;
      document.getElementById('heroVariantForm')?.addEventListener('submit', async e => {
        e.preventDefault();
        const res = await window.FlixoraStore.saveHeroAudioVariant({
          tmdbId: document.getElementById('hvTmdbId').value,
          mediaType: document.getElementById('hvMediaType').value,
          title: document.getElementById('hvTitle').value,
          langCode: document.getElementById('hvLangCode').value,
          langLabel: document.getElementById('hvLangLabel').value,
          youtubeVideoId: document.getElementById('hvYtId').value
        });
        window.toast?.(res.ok ? 'Hero audio variant saved!' : res.error);
        if (res.ok) {
          renderAdminBody();
          window.refreshHeroAudioLangControl?.();
        }
      });
      return;
    }

    if (activeTab === 'monetization') {
      const cfg = window.FlixoraStore.getAdSenseConfig();
      const val = window.FlixoraStore.validateAdSenseConfig(cfg);
      const logs = window.FlixoraStore.getAdLogs();
      body.innerHTML = `
        <div class="space-y-5">
          <div>
            <h3 class="text-sm font-black uppercase tracking-wider text-aiCyan">Monetization → Advertisements (Google AdSense)</h3>
            <p class="text-xs text-zinc-400 mt-1">Advertising stays disabled until valid Publisher ID and placement rules are configured. Never rendered on restricted 18+ or login/admin views.</p>
          </div>
          <form id="adsenseConfigForm" class="space-y-4 liquid-glass rounded-2xl p-4 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <label class="flex items-center gap-2 font-bold text-white cursor-pointer">
                <input id="adEnabled" type="checkbox" ${cfg.enabled ? 'checked' : ''} class="accent-aiCyan w-4 h-4">
                Enable Google AdSense
              </label>
              <label class="flex items-center gap-2 font-semibold text-zinc-200 cursor-pointer">
                <input id="adAutoAds" type="checkbox" ${cfg.autoAds ? 'checked' : ''} class="accent-aiCyan w-4 h-4">
                Enable Auto Ads
              </label>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-zinc-400 mb-1">AdSense Publisher ID</label>
                <input id="adPublisherId" type="text" value="${esc(cfg.publisherId)}" placeholder="ca-pub-XXXXXXXXXXXXXXXX" class="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:border-aiCyan focus:outline-none font-mono">
              </div>
              <div>
                <label class="block text-zinc-400 mb-1">Homepage Ad Unit ID</label>
                <input id="adUnitHome" type="text" value="${esc(cfg.adUnitIds?.homepage || '')}" placeholder="10-digit Ad Unit ID" class="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:border-aiCyan focus:outline-none font-mono">
              </div>
              <div>
                <label class="block text-zinc-400 mb-1">Movie Details Ad Unit ID</label>
                <input id="adUnitDetails" type="text" value="${esc(cfg.adUnitIds?.movieDetails || '')}" placeholder="10-digit Ad Unit ID" class="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:border-aiCyan focus:outline-none font-mono">
              </div>
              <div>
                <label class="block text-zinc-400 mb-1">Search Results Ad Unit ID</label>
                <input id="adUnitSearch" type="text" value="${esc(cfg.adUnitIds?.searchResults || '')}" placeholder="10-digit Ad Unit ID" class="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:border-aiCyan focus:outline-none font-mono">
              </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
              <label class="flex items-center gap-1.5 cursor-pointer"><input id="adPlaceHome" type="checkbox" ${cfg.placements?.homepage ? 'checked' : ''} class="accent-aiCyan"> Homepage</label>
              <label class="flex items-center gap-1.5 cursor-pointer"><input id="adPlaceDetails" type="checkbox" ${cfg.placements?.movieDetails ? 'checked' : ''} class="accent-aiCyan"> Details</label>
              <label class="flex items-center gap-1.5 cursor-pointer"><input id="adPlaceSearch" type="checkbox" ${cfg.placements?.searchResults ? 'checked' : ''} class="accent-aiCyan"> Search</label>
              <label class="flex items-center gap-1.5 cursor-pointer"><input id="adPlaceDesktop" type="checkbox" ${cfg.placements?.desktop !== false ? 'checked' : ''} class="accent-aiCyan"> Desktop</label>
              <label class="flex items-center gap-1.5 cursor-pointer"><input id="adPlaceMobile" type="checkbox" ${cfg.placements?.mobile !== false ? 'checked' : ''} class="accent-aiCyan"> Mobile</label>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-zinc-400 mb-1">Excluded Pages (comma-separated, locked policy pages always included)</label>
                <input id="adExcludedPages" type="text" value="${esc((cfg.excludedPages || []).join(', '))}" class="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:border-aiCyan focus:outline-none">
              </div>
              <div>
                <label class="block text-zinc-400 mb-1">Excluded Areas (comma-separated)</label>
                <input id="adExcludedAreas" type="text" value="${esc((cfg.excludedAreas || []).join(', '))}" class="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:border-aiCyan focus:outline-none">
              </div>
            </div>

            <div class="border-t border-white/10 pt-4 space-y-3">
              <div class="flex items-center justify-between">
                <span class="font-bold text-[#a8c7fa] uppercase tracking-wider">Adsterra &amp; Adult 18+ Script Controls</span>
                <label class="flex items-center gap-2 cursor-pointer font-bold text-white"><input id="adsterraEnabled" type="checkbox" ${cfg.adsterra?.enabled !== false ? 'checked' : ''} class="accent-[#a8c7fa]"> Enable Adsterra</label>
              </div>
              <div class="grid grid-cols-1 gap-2.5">
                <div>
                  <label class="block text-zinc-400 mb-1">Popunder Script URL (All Pages)</label>
                  <input id="adsterraPopUrl" type="url" value="${esc(cfg.adsterra?.popunderUrl || '')}" placeholder="https://aarems.org/1/..." class="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white font-mono">
                </div>
                <div>
                  <label class="block text-zinc-400 mb-1">Social Bar Script URL (All Pages)</label>
                  <input id="adsterraSocialUrl" type="url" value="${esc(cfg.adsterra?.socialBarUrl || '')}" placeholder="https://bancadeltempoidea.org/14/..." class="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white font-mono">
                </div>
                <div>
                  <label class="block text-rose-300 mb-1">Adult (18+) Ad Script URL (Loads only on 18+ Page)</label>
                  <input id="adsterraAdultUrl" type="url" value="${esc(cfg.adsterra?.adultUrl || '')}" placeholder="Optional Adsterra Adult script URL" class="w-full bg-black/40 border border-rose-500/30 rounded-xl px-3 py-2 text-white font-mono">
                </div>
                <div>
                  <label class="block text-zinc-400 mb-1">Banner / Native Ad Code (HTML / &lt;script&gt; for Homepage, Categories, Details &amp; Search)</label>
                  <textarea id="adsterraBannerHtml" rows="3" placeholder="Paste Adsterra Banner / Native <script> code here..." class="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white font-mono text-[11px]">${esc(cfg.adsterra?.bannerHtml || '')}</textarea>
                </div>
                <div>
                  <label class="block text-rose-300 mb-1">18+ Adult Banner / Native Ad Code (Loads only on 18+ Page)</label>
                  <textarea id="adsterraAdultBannerHtml" rows="2" placeholder="Optional 18+ Banner <script> code..." class="w-full bg-black/40 border border-rose-500/30 rounded-xl px-3 py-2 text-white font-mono text-[11px]">${esc(cfg.adsterra?.adultBannerHtml || '')}</textarea>
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span class="px-3 py-1 rounded-full font-bold ${val.valid ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'}">
                ${val.valid ? 'Configuration Valid' : esc(val.errors[0])}
              </span>
              <button type="submit" class="bg-[#a8c7fa] hover:bg-[#c2e7ff] text-[#062e6f] font-bold px-5 py-2 rounded-full cursor-pointer">Save Ad Settings</button>
            </div>
          </form>

          <div class="liquid-glass rounded-2xl p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h4 class="text-xs font-bold uppercase text-zinc-300">Ad Placement Preview (Where &amp; How Ads Appear — No Live Site Loaded)</h4>
              <span id="adPreviewScriptStatus" class="text-[11px] text-[#a8c7fa]">Checking ad scripts...</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-[11px]">
              <div class="bg-[#111318] border border-white/10 rounded-xl p-3 space-y-2">
                <p class="font-bold text-white">1. Homepage</p>
                <div class="border border-white/10 rounded-lg p-2 space-y-1.5 bg-black/40">
                  <div class="h-3 rounded bg-white/10 w-full"></div>
                  <div class="h-7 rounded border border-dashed border-[#a8c7fa]/60 bg-[#004a77]/30 flex items-center justify-center text-[9px] text-[#c2e7ff]">AD BANNER (#adSlotHomepage)</div>
                  <div class="grid grid-cols-4 gap-1"><div class="h-6 rounded bg-white/10"></div><div class="h-6 rounded bg-white/10"></div><div class="h-6 rounded bg-white/10"></div><div class="h-6 rounded bg-white/10"></div></div>
                </div>
                <p class="text-zinc-400">Banner + Popunder + Social Bar</p>
              </div>
              <div class="bg-[#111318] border border-white/10 rounded-xl p-3 space-y-2">
                <p class="font-bold text-white">2. Movies / TV / Anime / K-Drama</p>
                <div class="border border-white/10 rounded-lg p-2 space-y-1.5 bg-black/40">
                  <div class="h-3 rounded bg-white/10 w-2/3"></div>
                  <div class="h-7 rounded border border-dashed border-[#a8c7fa]/60 bg-[#004a77]/30 flex items-center justify-center text-[9px] text-[#c2e7ff]">AD BANNER (#adSlotDedicated)</div>
                  <div class="grid grid-cols-4 gap-1"><div class="h-6 rounded bg-white/10"></div><div class="h-6 rounded bg-white/10"></div><div class="h-6 rounded bg-white/10"></div><div class="h-6 rounded bg-white/10"></div></div>
                </div>
                <p class="text-zinc-400">Banner + Popunder + Social Bar</p>
              </div>
              <div class="bg-[#111318] border border-white/10 rounded-xl p-3 space-y-2">
                <p class="font-bold text-white">3. Movie Details Modal</p>
                <div class="border border-white/10 rounded-lg p-2 space-y-1.5 bg-black/40">
                  <div class="h-4 rounded bg-white/10 w-full"></div>
                  <div class="h-4 rounded bg-white/10 w-3/4"></div>
                  <div class="h-7 rounded border border-dashed border-[#a8c7fa]/60 bg-[#004a77]/30 flex items-center justify-center text-[9px] text-[#c2e7ff]">AD BANNER (#adSlotDetails)</div>
                  <div class="h-3 rounded bg-white/10 w-1/2"></div>
                </div>
                <p class="text-zinc-400">Above Dubbed Languages</p>
              </div>
              <div class="bg-[#111318] border border-white/10 rounded-xl p-3 space-y-2">
                <p class="font-bold text-white">4. Search Results Page</p>
                <div class="border border-white/10 rounded-lg p-2 space-y-1.5 bg-black/40">
                  <div class="grid grid-cols-4 gap-1"><div class="h-6 rounded bg-white/10"></div><div class="h-6 rounded bg-white/10"></div><div class="h-6 rounded bg-white/10"></div><div class="h-6 rounded bg-white/10"></div></div>
                  <div class="h-7 rounded border border-dashed border-[#a8c7fa]/60 bg-[#004a77]/30 flex items-center justify-center text-[9px] text-[#c2e7ff]">AD BANNER (#adSlotSearch)</div>
                </div>
                <p class="text-zinc-400">Below Search Grid</p>
              </div>
              <div class="bg-[#111318] border border-rose-500/30 rounded-xl p-3 space-y-2">
                <p class="font-bold text-rose-300">5. 18+ Page</p>
                <div class="border border-rose-500/20 rounded-lg p-2 space-y-1.5 bg-black/40">
                  <div class="h-7 rounded border border-dashed border-rose-400/50 bg-rose-500/15 flex items-center justify-center text-[9px] text-rose-200">18+ ADULT AD ONLY</div>
                  <div class="grid grid-cols-4 gap-1"><div class="h-6 rounded bg-white/10"></div><div class="h-6 rounded bg-white/10"></div><div class="h-6 rounded bg-white/10"></div><div class="h-6 rounded bg-white/10"></div></div>
                </div>
                <p class="text-rose-200">AdSense Excluded • Adult Script: ${cfg.adsterra?.adultUrl || cfg.adsterra?.adultBannerHtml ? 'Active' : 'Off'}</p>
              </div>
              <div class="bg-[#111318] border border-white/10 rounded-xl p-3 space-y-2">
                <p class="font-bold text-white">6. Floating &amp; Click Ads</p>
                <div class="border border-white/10 rounded-lg p-2 space-y-1.5 bg-black/40">
                  <div class="h-6 rounded bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-[9px] text-emerald-200">Social Bar (Bottom/Corner)</div>
                  <div class="h-6 rounded bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-[9px] text-amber-200">Popunder (On User Click)</div>
                </div>
                <p class="text-zinc-400">Desktop: ${cfg.placements?.desktop !== false ? 'Yes' : 'No'} • Mobile: ${cfg.placements?.mobile !== false ? 'Yes' : 'No'}</p>
              </div>
            </div>
          </div>

          <div class="space-y-1.5">
            <h4 class="text-xs font-bold uppercase text-zinc-300">Ad Loading Status & Error Logs</h4>
            <div class="max-h-36 overflow-y-auto custom-scrollbar space-y-1">
              ${logs.length ? logs.map(l => `<div class="text-[11px] font-mono bg-white/5 px-3 py-1.5 rounded-lg text-zinc-300">[${esc(l.level.toUpperCase())}] ${esc(l.ts)} — ${esc(l.message)}</div>`).join('') : '<p class="text-xs text-zinc-500">No ad events logged yet.</p>'}
            </div>
          </div>
        </div>
      `;
      document.getElementById('adsenseConfigForm')?.addEventListener('submit', async e => {
        e.preventDefault();
        const parseCsv = id => document.getElementById(id).value.split(',').map(s => s.trim()).filter(Boolean);
        const res = await window.FlixoraStore.saveAdSenseConfig({
          enabled: document.getElementById('adEnabled').checked,
          autoAds: document.getElementById('adAutoAds').checked,
          publisherId: document.getElementById('adPublisherId').value,
          adUnitIds: {
            homepage: document.getElementById('adUnitHome').value,
            movieDetails: document.getElementById('adUnitDetails').value,
            searchResults: document.getElementById('adUnitSearch').value
          },
          placements: {
            homepage: document.getElementById('adPlaceHome').checked,
            movieDetails: document.getElementById('adPlaceDetails').checked,
            searchResults: document.getElementById('adPlaceSearch').checked,
            desktop: document.getElementById('adPlaceDesktop').checked,
            mobile: document.getElementById('adPlaceMobile').checked
          },
          excludedPages: parseCsv('adExcludedPages'),
          excludedAreas: parseCsv('adExcludedAreas'),
          adsterra: {
            enabled: document.getElementById('adsterraEnabled').checked,
            popunderUrl: document.getElementById('adsterraPopUrl').value.trim(),
            socialBarUrl: document.getElementById('adsterraSocialUrl').value.trim(),
            adultUrl: document.getElementById('adsterraAdultUrl').value.trim(),
            bannerHtml: document.getElementById('adsterraBannerHtml').value.trim(),
            adultBannerHtml: document.getElementById('adsterraAdultBannerHtml').value.trim()
          }
        });
        window.toast?.(res.ok ? 'Ad settings saved!' : res.error);
        if (res.ok) {
          renderAdminBody();
        }
      });
      // Probe Adsterra script reachability for live admin status indicator
      const stEl = document.getElementById('adPreviewScriptStatus');
      const testUrl = cfg.adsterra?.popunderUrl || cfg.adsterra?.socialBarUrl;
      if (stEl && testUrl) {
        fetch(testUrl, { mode: 'no-cors' }).then(() => {
          stEl.textContent = 'Reachable (Note: Adsterra fills only on live domain, not localhost)';
          stEl.className = 'text-[11px] text-emerald-300';
        }).catch(() => {
          stEl.textContent = 'Blocked (AdBlocker / Network)';
          stEl.className = 'text-[11px] text-rose-300';
        });
      } else if (stEl) {
        stEl.textContent = 'No Adsterra URL configured';
      }
      return;
    }

    if (activeTab === 'restricted') {
      const rc = window.FlixoraStore.getRestrictedConfig();
      body.innerHTML = `
        <div class="space-y-6 text-xs">
          <div>
            <h3 class="text-base font-bold text-rose-300">18+ Studio • Custom Title, Local Video, Subtitles &amp; Audio Publisher</h3>
            <p class="text-[#c4c6d0] mt-1">Upload local videos/images/subtitles/audio or link external media, configure exact visibility (18+ Page &amp; Search), and manage compliance. Google AdSense is excluded.</p>
          </div>

          <form id="custom18PublishForm" class="bg-[#111318] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
            <h4 class="text-xs font-bold uppercase tracking-wider text-[#a8c7fa]">Publish New 18+ Title</h4>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input id="c18Title" type="text" required placeholder="Title *" class="bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
              <input id="c18Tagline" type="text" placeholder="Tagline" class="bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
              <input id="c18Year" type="text" placeholder="Year (e.g. 2026)" class="bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
              <input id="c18Runtime" type="text" placeholder="Runtime (e.g. 1h 45m)" class="bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
              <input id="c18Language" type="text" placeholder="Primary Audio (Hindi, English, Japanese)" class="bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
              <select id="c18Rating" class="bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
                <option value="18+">18+</option>
                <option value="A">A-Rated</option>
                <option value="NC-17">NC-17</option>
              </select>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input id="c18Genres" type="text" placeholder="Genres (comma-separated: Thriller, Drama)" class="bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
              <input id="c18Cast" type="text" placeholder="Cast &amp; Crew names" class="bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
            </div>
            <textarea id="c18Overview" rows="2" placeholder="Storyline / Overview" class="w-full bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white"></textarea>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-white/10 pt-3">
              <div class="space-y-1.5">
                <label class="block text-[#c4c6d0]">Poster Image (URL or Local Upload)</label>
                <input id="c18PosterUrl" type="text" placeholder="https://... or upload below" class="w-full bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
                <input id="c18PosterFile" type="file" accept="image/jpeg,image/png,image/webp" class="text-zinc-300">
              </div>
              <div class="space-y-1.5">
                <label class="block text-[#c4c6d0]">Backdrop Image (URL or Local Upload)</label>
                <input id="c18BackdropUrl" type="text" placeholder="https://... or upload below" class="w-full bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
                <input id="c18BackdropFile" type="file" accept="image/jpeg,image/png,image/webp" class="text-zinc-300">
              </div>
              <div class="space-y-1.5">
                <label class="block text-[#c4c6d0]">Video File / Link (MP4, WebM, or URL)</label>
                <input id="c18VideoUrl" type="text" placeholder="https://... or upload local video" class="w-full bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
                <input id="c18VideoFile" type="file" accept="video/mp4,video/webm" class="text-zinc-300">
              </div>
              <div class="space-y-1.5">
                <label class="block text-[#c4c6d0]">Subtitle Track (.vtt / .srt upload or URL)</label>
                <div class="flex gap-2">
                  <input id="c18SubLabel" type="text" placeholder="Label (English/Hindi)" class="w-1/3 bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
                  <input id="c18SubUrl" type="text" placeholder="Subtitle URL or upload" class="w-2/3 bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
                </div>
                <input id="c18SubFile" type="file" accept=".vtt,.srt,text/vtt" class="text-zinc-300">
              </div>
              <div class="space-y-1.5 sm:col-span-2">
                <label class="block text-[#c4c6d0]">Alternate Dubbed Audio / Video Track (Optional)</label>
                <div class="flex flex-wrap gap-2">
                  <input id="c18AltLabel" type="text" placeholder="Dub Label (e.g. Hindi Dub)" class="w-44 bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
                  <input id="c18AltUrl" type="text" placeholder="Alternate video/audio URL or upload" class="flex-1 bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
                  <input id="c18AltFile" type="file" accept="video/mp4,video/webm,audio/mpeg,audio/aac" class="text-zinc-300">
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-4 border-t border-white/10 pt-3">
              <label class="flex items-center gap-2 cursor-pointer"><input id="c18ShowPage" type="checkbox" checked class="accent-[#a8c7fa]"> Show on 18+ Page</label>
              <label class="flex items-center gap-2 cursor-pointer"><input id="c18ShowSearch" type="checkbox" checked class="accent-[#a8c7fa]"> Show in 18+ Search</label>
              <label class="flex items-center gap-2 cursor-pointer text-rose-300"><input id="c18RightsOk" type="checkbox" required class="accent-rose-400"> Lawful Distribution Rights Confirmed</label>
            </div>
            <div class="flex items-center justify-between gap-2">
              <span id="c18UploadStatus" class="text-[11px] text-[#a8c7fa]"></span>
              <button type="submit" class="bg-[#a8c7fa] hover:bg-[#c2e7ff] text-[#062e6f] font-bold px-6 py-2 rounded-full cursor-pointer">Publish 18+ Title</button>
            </div>
          </form>

          <div class="space-y-2">
            <h4 class="text-xs font-bold uppercase tracking-wider text-[#c4c6d0]">Published Custom 18+ Titles</h4>
            <div id="custom18AdminList" class="space-y-2 text-zinc-400">Loading...</div>
          </div>

          <form id="restrictedConfigForm" class="bg-[#111318] border border-white/10 rounded-2xl p-4 space-y-3">
            <h4 class="text-xs font-bold uppercase tracking-wider text-rose-300">Compliance Settings (Supabase)</h4>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-zinc-400 mb-1">Age Rating Classification</label>
                <input id="rcAgeRating" type="text" value="${esc(rc.ageRating)}" class="w-full bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
              </div>
              <div>
                <label class="block text-zinc-400 mb-1">Placeholder Title</label>
                <input id="rcTitle" type="text" value="${esc(rc.advisoryMetadata?.title || '')}" class="w-full bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">
              </div>
            </div>
            <textarea id="rcSummary" rows="2" class="w-full bg-[#1d2026] border border-white/15 rounded-xl px-3 py-2 text-white">${esc(rc.advisoryMetadata?.summary || '')}</textarea>
            <div class="space-y-2 pt-1">
              <label class="flex items-center gap-2 cursor-pointer"><input id="rcLegal" type="checkbox" ${rc.legalReviewCompleted ? 'checked' : ''} class="accent-rose-400"> Lawful Distribution Rights & Legal Review Verified</label>
              <label class="flex items-center gap-2 cursor-pointer"><input id="rcAgeGate" type="checkbox" ${rc.ageVerificationGateReady ? 'checked' : ''} class="accent-rose-400"> Reliable Age Verification Gate Active</label>
              <label class="flex items-center gap-2 cursor-pointer font-bold text-rose-300"><input id="rcPublish" type="checkbox" ${rc.publishingEnabled ? 'checked' : ''} class="accent-rose-400"> Enable Restricted Publishing</label>
            </div>
            <div class="flex justify-end">
              <button type="submit" class="bg-rose-500 hover:bg-rose-400 text-black font-bold px-5 py-2 rounded-full cursor-pointer">Save Compliance Settings</button>
            </div>
          </form>
        </div>
      `;

      // Load custom 18+ list
      fetch('/api/custom-18').then(r => r.json()).then(d => {
        const listEl = document.getElementById('custom18AdminList');
        if (!listEl) return;
        const items = d.items || [];
        listEl.innerHTML = items.length ? items.map(it => `
          <div class="flex flex-wrap items-center justify-between gap-2 bg-[#111318] border border-white/10 rounded-xl p-3">
            <div>
              <span class="font-bold text-white">${esc(it.title)}</span>
              <span class="ml-2 px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px]">${esc(it.ageRating)}</span>
              <span class="ml-2 text-zinc-400">${it.showIn18Page ? '18+ Page' : ''} ${it.showInSearch ? '• Search' : ''}</span>
            </div>
            <button type="button" onclick="FlixoraAdmin.deleteCustom18('${esc(it.id)}')" class="text-red-400 hover:text-red-300 font-bold cursor-pointer">Delete</button>
          </div>
        `).join('') : '<p class="text-xs text-zinc-500">No custom 18+ titles published yet.</p>';
      }).catch(() => {});

      document.getElementById('custom18PublishForm')?.addEventListener('submit', async e => {
        e.preventDefault();
        const statusEl = document.getElementById('c18UploadStatus');
        const pFile = document.getElementById('c18PosterFile').files?.[0];
        const bFile = document.getElementById('c18BackdropFile').files?.[0];
        const vFile = document.getElementById('c18VideoFile').files?.[0];
        const sFile = document.getElementById('c18SubFile').files?.[0];
        const aFile = document.getElementById('c18AltFile').files?.[0];

        const posterUrl = pFile ? await uploadLocalAsset(pFile, statusEl) : document.getElementById('c18PosterUrl').value.trim();
        const backdropUrl = bFile ? await uploadLocalAsset(bFile, statusEl) : document.getElementById('c18BackdropUrl').value.trim();
        const videoUrl = vFile ? await uploadLocalAsset(vFile, statusEl) : document.getElementById('c18VideoUrl').value.trim();
        const subUrl = sFile ? await uploadLocalAsset(sFile, statusEl) : document.getElementById('c18SubUrl').value.trim();
        const altUrl = aFile ? await uploadLocalAsset(aFile, statusEl) : document.getElementById('c18AltUrl').value.trim();

        const payload = {
          title: document.getElementById('c18Title').value.trim(),
          tagline: document.getElementById('c18Tagline').value.trim(),
          year: document.getElementById('c18Year').value.trim(),
          runtime: document.getElementById('c18Runtime').value.trim(),
          language: document.getElementById('c18Language').value.trim() || 'Hindi',
          ageRating: document.getElementById('c18Rating').value,
          genres: document.getElementById('c18Genres').value.split(',').map(s => s.trim()).filter(Boolean),
          cast: document.getElementById('c18Cast').value.trim(),
          overview: document.getElementById('c18Overview').value.trim(),
          posterUrl,
          backdropUrl,
          videoUrl,
          subtitles: subUrl ? [{ label: document.getElementById('c18SubLabel').value.trim() || 'Subtitles', lang: 'en', url: subUrl }] : [],
          audioTracks: altUrl ? [{ label: document.getElementById('c18AltLabel').value.trim() || 'Alternate Audio', url: altUrl }] : [],
          showIn18Page: document.getElementById('c18ShowPage').checked,
          showInSearch: document.getElementById('c18ShowSearch').checked,
          rightsVerified: document.getElementById('c18RightsOk').checked
        };

        const res = await fetch('/api/admin/custom-18', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        window.toast?.(data.ok ? 'Custom 18+ title published!' : (data.error || 'Publish failed'));
        if (data.ok) renderAdminBody();
      });

      document.getElementById('restrictedConfigForm')?.addEventListener('submit', async e => {
        e.preventDefault();
        const res = await window.FlixoraStore.saveRestrictedConfig({
          ageRating: document.getElementById('rcAgeRating').value,
          legalReviewCompleted: document.getElementById('rcLegal').checked,
          ageVerificationGateReady: document.getElementById('rcAgeGate').checked,
          publishingEnabled: document.getElementById('rcPublish').checked,
          advisoryMetadata: {
            title: document.getElementById('rcTitle').value,
            summary: document.getElementById('rcSummary').value,
            contentWarnings: ['Adults Only (18+)', 'AdSense Excluded']
          }
        });
        window.toast?.(res.ok ? 'Compliance settings saved!' : res.error);
        if (res.ok) renderAdminBody();
      });
      return;
    }

    if (activeTab === 'audit') {
      body.innerHTML = `<div class="space-y-3 text-xs"><div class="flex items-center justify-between"><h3 class="text-sm font-black uppercase text-aiCyan">Server Audit Logs</h3><button type="button" onclick="FlixoraAdmin.signOutAdmin()" class="liquid-pill px-4 py-1.5 rounded-full text-red-300 font-bold cursor-pointer">Sign Out</button></div><div id="auditLogRows" class="text-zinc-400">Loading audit logs...</div></div>`;
      window.FlixoraStore.fetchAuditLogs(25).then(res => {
        const el = document.getElementById('auditLogRows');
        if (!el) return;
        if (!res.ok) {
          el.textContent = res.error;
          return;
        }
        el.innerHTML = res.logs.length ? res.logs.map(l => `
          <div class="bg-white/5 border border-white/10 rounded-xl p-2.5 mb-2 font-mono text-[11px]">
            <span class="text-aiCyan">${esc(l.action)}</span> • ${esc(l.target_resource)} • <span class="text-zinc-400">${esc(l.actor_email)}</span> • ${esc(l.created_at)}
          </div>
        `).join('') : '<p class="text-zinc-500">No audit entries yet.</p>';
      });
    }
  }

  async function removeHeroVariant(tmdbId, mediaType, langCode) {
    const res = await window.FlixoraStore.deleteHeroAudioVariant(tmdbId, mediaType, langCode);
    window.toast?.(res.ok ? 'Variant deleted.' : res.error);
    if (res.ok) {
      renderAdminBody();
      window.refreshHeroAudioLangControl?.();
    }
  }

  async function signOutAdmin() {
    await window.FlixoraStore.signOut();
    showAdminLogin();
    window.toast?.('Signed out.');
  }

  function renderAdSlots() {
    const cfg = window.FlixoraStore.getAdSenseConfig();
    const val = window.FlixoraStore.validateAdSenseConfig(cfg);
    const isMobile = window.innerWidth < 640;
    const deviceAllowed = isMobile ? cfg.placements?.mobile !== false : cfg.placements?.desktop !== false;
    const isRestrictedPage = window.page === 'adult18' || (cfg.excludedPages || []).includes(window.page);

    const slots = [
      { id: 'adSlotHomepage', enabled: cfg.placements?.homepage, unitId: cfg.adUnitIds?.homepage, pageKey: 'home' },
      { id: 'adSlotDedicated', enabled: cfg.placements?.homepage, unitId: cfg.adUnitIds?.homepage, pageKey: 'dedicated' },
      { id: 'adSlotDetails', enabled: cfg.placements?.movieDetails, unitId: cfg.adUnitIds?.movieDetails, pageKey: 'details' },
      { id: 'adSlotSearch', enabled: cfg.placements?.searchResults, unitId: cfg.adUnitIds?.searchResults, pageKey: 'search' }
    ];

    const canLoadGlobal = cfg.enabled && val.valid && deviceAllowed && !isRestrictedPage;
    if (canLoadGlobal && !adsenseScriptLoaded) {
      adsenseScriptLoaded = true;
      const s = document.createElement('script');
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(cfg.publisherId)}`;
      s.onerror = () => window.FlixoraStore.logAdEvent('error', 'Failed to load AdSense script.');
      document.head.appendChild(s);
    }

    const adst = cfg.adsterra;
    const customBanner = isRestrictedPage
      ? (adst?.adultBannerHtml || adst?.bannerHtml || '')
      : (adst?.bannerHtml || adst?.adultBannerHtml || '');

    slots.forEach(slot => {
      const el = document.getElementById(slot.id);
      if (!el) return;
      const canAdSense = canLoadGlobal && slot.enabled && window.FlixoraStore.isValidAdUnitId(slot.unitId);
      const canAdsterraBanner = adst?.enabled !== false && Boolean(customBanner);

      if (canAdSense) {
        const key = `adsense:${cfg.publisherId}:${slot.unitId}`;
        if (el.dataset.renderedKey === key) return;
        el.dataset.renderedKey = key;
        el.classList.remove('hidden');
        el.innerHTML = `
          <div class="my-4 p-3 rounded-2xl border border-white/10 bg-white/[0.03] text-center">
            <div class="text-[10px] uppercase tracking-widest text-zinc-400 mb-2">Advertisement</div>
            <ins class="adsbygoogle" style="display:block" data-ad-client="${esc(cfg.publisherId)}" data-ad-slot="${esc(slot.unitId)}" data-ad-format="auto" data-full-width-responsive="true"></ins>
          </div>
        `;
        try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch {}
      } else if (canAdsterraBanner) {
        const key = `banner:${customBanner.length}:${customBanner.slice(0, 32)}`;
        if (el.dataset.renderedKey === key) return;
        el.dataset.renderedKey = key;
        el.classList.remove('hidden');
        el.innerHTML = `<div class="my-4 p-3 rounded-2xl border border-white/10 bg-white/[0.03] text-center"><div class="text-[10px] uppercase tracking-widest text-zinc-400 mb-2">Advertisement</div><iframe class="w-full min-h-[100px] border-0 bg-transparent overflow-hidden" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-top-navigation-by-user-activation"></iframe></div>`;
        const ifr = el.querySelector('iframe');
        if (ifr) {
          ifr.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;display:flex;justify-content:center;align-items:center;background:transparent;overflow:hidden;}</style></head><body>${customBanner}</body></html>`;
        }
      } else {
        el.dataset.renderedKey = '';
        el.classList.add('hidden');
        el.innerHTML = '';
      }
    });

    // Dynamic Adsterra Script Loader (Standard + Adult scripts across pages)
    if (adst?.enabled !== false && !document.getElementById('adminDashboardView')) {
      const loadScriptOnce = (id, src) => {
        if (!src || document.getElementById(id) || document.querySelector(`script[src="${src}"]`)) return;
        const sc = document.createElement('script');
        sc.id = id;
        sc.setAttribute('data-cfasync', 'false');
        sc.src = src;
        sc.onload = () => window.FlixoraStore.logAdEvent('info', `Loaded ad script: ${src}`);
        sc.onerror = () => window.FlixoraStore.logAdEvent('error', `Blocked/failed ad script: ${src}`);
        document.body.appendChild(sc);
      };
      loadScriptOnce('fxAdsterraPop', adst?.popunderUrl);
      loadScriptOnce('fxAdsterraSocial', adst?.socialBarUrl);
      if (adst?.adultUrl) {
        loadScriptOnce('fxAdsterraAdult', adst.adultUrl);
      }
    }
  }

  function renderRestrictedCard(targetId = 'restrictedComplianceSection') {
    const host = document.getElementById(targetId);
    if (!host) return;
    const rc = window.FlixoraStore.getRestrictedConfig();
    host.innerHTML = `
      <div class="rounded-3xl border border-rose-500/30 bg-gradient-to-br from-rose-950/35 via-zinc-950/90 to-black p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/40">${esc(rc.ageRating || '18+ / A-Rated')}</span>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/5 text-zinc-300 border border-white/10">${rc.publishingEnabled ? 'Admin Verified' : 'Locked • Compliance Placeholder'}</span>
            <span class="text-[10px] text-zinc-400">Ads Excluded</span>
          </div>
          <h3 class="text-base sm:text-lg font-black text-white">${esc(rc.advisoryMetadata?.title || 'Restricted 18+ Vault (Compliance Placeholder)')}</h3>
          <p class="text-xs text-zinc-300 max-w-2xl">${esc(rc.advisoryMetadata?.summary || '')}</p>
        </div>
        <span class="liquid-pill shrink-0 px-4 py-2 rounded-full text-xs font-bold text-rose-300 border-rose-500/40 select-none">
          🔒 Access Locked • Pending Review
        </span>
      </div>
    `;
  }

  async function init() {
    await window.FlixoraStore.init();
    renderAdSlots();
  }

  async function initAdminPage() {
    await window.FlixoraStore.init();
    const st = window.FlixoraStore.getPublicStatus();
    if (st.isAdmin) {
      showAdminDashboard();
    } else {
      showAdminLogin();
    }
  }

  async function deleteCustom18(id) {
    const res = await fetch(`/api/admin/custom-18?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders()
    });
    const data = await res.json();
    window.toast?.(data.ok ? 'Deleted.' : (data.error || 'Delete failed'));
    if (data.ok) renderAdminBody();
  }

  return {
    init,
    initAdminPage,
    handleLoginSubmit,
    openAdminPanel,
    switchTab,
    removeHeroVariant,
    deleteCustom18,
    signOutAdmin,
    renderAdSlots,
    renderRestrictedCard
  };
})();
