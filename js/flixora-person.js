/**
 * FlixoraPerson — Cinematic Flixora Star Profile Modal
 * Supports TMDB Person IDs and Jikan/MAL Person IDs (including 18+ cast).
 * Includes: Backdrop Hero, Context Movie Photos & Videos, Featured Trailers/Clips Player,
 * Upcoming Projects, Known For, Awards & Recognition, Bio/Personal Details,
 * Study/Education, Public Residence (hidden if not public), Photo Gallery, and Full Credits.
 */
window.FlixoraPerson = (() => {
  let activeCredits = [];
  let activeFilter = 'all';
  let activeSource = 'tmdb';
  let activePhotos = [];
  let showAllPhotos = false;

  const $ = id => document.getElementById(id);
  const esc = s => window.FlixoraStore ? window.FlixoraStore.escHtml(s) : String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  function calcAge(birthday, deathday) {
    if (!birthday) return null;
    const b = new Date(birthday);
    if (isNaN(b.getTime())) return null;
    const end = deathday ? new Date(deathday) : new Date();
    let age = end.getFullYear() - b.getFullYear();
    const m = end.getMonth() - b.getMonth();
    if (m < 0 || (m === 0 && end.getDate() < b.getDate())) age--;
    return age >= 0 ? age : null;
  }

  async function fetchWikiExtras(name) {
    if (!name) return { bio: '', study: '', residence: '', height: '', awards: '', wikiImages: [] };
    try {
      const sUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(name)}&format=json&origin=*&srlimit=1`;
      const sRes = await (await fetch(sUrl)).json();
      const title = sRes?.query?.search?.[0]?.title;
      if (!title) return { bio: '', study: '', residence: '', height: '', awards: '', wikiImages: [] };

      const [pRes, imgRes] = await Promise.all([
        fetch(`https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&titles=${encodeURIComponent(title)}&format=json&origin=*`).then(r => r.json()),
        fetch(`https://en.wikipedia.org/w/api.php?action=query&generator=images&gimlimit=30&prop=imageinfo&iiprop=url|mime&titles=${encodeURIComponent(title)}&format=json&origin=*`).then(r => r.json()).catch(() => null)
      ]);
      const ext = Object.values(pRes?.query?.pages || {})[0]?.extract || '';
      const wikiPages = Object.values(imgRes?.query?.pages || {});
      const wikiImages = wikiPages
        .map(p => p.imageinfo?.[0])
        .filter(info => info?.url && /^image\/(jpeg|png|webp)$/i.test(info.mime || '') && !/commons-logo|icon|flag|edit|ambox|star|wiki/i.test(info.url))
        .map(info => info.url);

      if (!ext) return { bio: '', study: '', residence: '', height: '', awards: '', wikiImages };

      const studyMatch = ext.match(/[^.]*\b(studied|graduated|university|college|school|academy|conservatory|degree in)\b[^.]*\./i);
      const resMatch = ext.match(/[^.]*\b(resides in|lives in|residence in|home in)\b[^.]*\./i);
      const heightMatch = ext.match(/\b(\d\s*(?:ft|feet|′|')\s*\d{1,2}\s*(?:in|inches|″|")?|\d\.\d{2}\s*m)\b/i);
      const awardMatches = ext.match(/[^.]*\b(won|nominated|award|academy award|oscar|golden globe|emmy|bafta|filmfare|sag award|grammy)\b[^.]*\./gi);

      return {
        bio: ext.split(/\n+/).find(p => p.trim().length > 60) || '',
        study: studyMatch ? studyMatch[0].trim() : '',
        residence: resMatch ? resMatch[0].trim() : '',
        height: heightMatch ? heightMatch[0].trim() : '',
        awards: awardMatches ? awardMatches.slice(0, 3).map(s => s.trim()).join(' ') : '',
        wikiImages
      };
    } catch {
      return { bio: '', study: '', residence: '', height: '', awards: '', wikiImages: [] };
    }
  }

  function playVideo(ytKey) {
    const host = $('personVideoPlayerHost');
    const closeBtn = $('personCloseVidBtn');
    if (!host || !ytKey) return;
    const originQ = location.protocol.startsWith('http') ? `&origin=${encodeURIComponent(location.origin)}` : '';
    host.classList.remove('hidden');
    closeBtn?.classList.remove('hidden');
    host.innerHTML = `<iframe class="w-full h-full border-0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen src="https://www.youtube.com/embed/${encodeURIComponent(ytKey)}?autoplay=1&rel=0&playsinline=1${originQ}"></iframe>`;
    host.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function stopVideo() {
    const host = $('personVideoPlayerHost');
    const closeBtn = $('personCloseVidBtn');
    if (host) {
      host.innerHTML = '';
      host.classList.add('hidden');
    }
    closeBtn?.classList.add('hidden');
  }

  function renderFilmographyGrid() {
    const grid = $('personCreditsGrid');
    if (!grid) return;
    const IMG = window.IMG || 'https://image.tmdb.org/t/p/w500';
    const FALLBACK = window.FALLBACK_POSTER || '';

    const filtered = activeCredits.filter(c => {
      if (activeFilter === 'all') return true;
      if (activeFilter === 'movie') return c.media_type === 'movie';
      if (activeFilter === 'tv') return c.media_type === 'tv';
      if (activeFilter === 'crew') return Boolean(c._isCrew);
      if (activeFilter === 'anime_dub') return c._isAnimeOrDub;
      if (activeFilter === 'adult18') return Boolean(c.adult);
      return true;
    });

    if (!filtered.length) {
      grid.innerHTML = '<p class="text-xs text-zinc-400 col-span-full py-6 text-center">No credits in this category.</p>';
      return;
    }

    grid.innerHTML = filtered.slice(0, 120).map(c => {
      const poster = c.poster_path
        ? (c.poster_path.startsWith('http') ? c.poster_path : IMG + c.poster_path)
        : FALLBACK;
      const title = esc(c.title || c.name || 'Untitled');
      const role = esc(c.character || c.job || (c._isAnimeOrDub ? 'Voice / Dub' : ''));
      const yr = esc((c.release_date || c.first_air_date || '').slice(0, 4));
      const clickFn = activeSource === 'jikan'
        ? `FlixoraPerson.openTitle(${Number(c.id)}, 'jikan')`
        : `FlixoraPerson.openTitle(${Number(c.id)}, '${c.media_type === 'tv' ? 'tv' : 'movie'}')`;

      return `
        <button type="button" onclick="${clickFn}" class="text-left liquid-glass rounded-xl overflow-hidden hover:border-aiCyan transition cursor-pointer group">
          <div class="relative h-44 bg-zinc-900 overflow-hidden">
            <img src="${poster}" loading="lazy" decoding="async" class="w-full h-full object-cover group-hover:scale-105 transition duration-300">
            ${c.adult ? '<span class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-rose-500/90 text-black text-[9px] font-black">18+</span>' : ''}
            ${yr ? `<span class="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-aiCyan text-[9px] font-bold">${yr}</span>` : ''}
          </div>
          <div class="p-2 space-y-0.5">
            <p class="text-[11px] font-bold text-white truncate">${title}</p>
            ${role ? `<p class="text-[10px] text-zinc-400 truncate">${role}</p>` : ''}
          </div>
        </button>
      `;
    }).join('');
  }

  function renderPhotos() {
    const gal = $('personGallery');
    const countEl = $('personPhotoCount');
    const seeAllBtn = $('personSeeAllPhotosBtn');
    if (!gal) return;
    const IMG = window.IMG || 'https://image.tmdb.org/t/p/w500';
    const ORG = window.ORG || 'https://image.tmdb.org/t/p/original';
    const toThumb = p => p.startsWith('http') ? p : IMG + p;
    const toFull = p => p.startsWith('http') ? p : ORG + p;

    if (countEl) countEl.textContent = `${activePhotos.length} Photo${activePhotos.length === 1 ? '' : 's'}`;
    if (seeAllBtn) {
      seeAllBtn.classList.toggle('hidden', activePhotos.length <= 12);
      seeAllBtn.textContent = showAllPhotos ? 'Collapse Photos' : `See All Photos (${activePhotos.length})`;
    }

    if (!activePhotos.length) {
      gal.className = 'flex gap-3 overflow-x-auto custom-scrollbar pb-2';
      gal.innerHTML = '<p class="text-xs text-zinc-500">No additional photos available.</p>';
      return;
    }

    const list = showAllPhotos ? activePhotos : activePhotos.slice(0, 30);
    if (showAllPhotos) {
      gal.className = 'grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5 max-h-[520px] overflow-y-auto custom-scrollbar pr-1';
      gal.innerHTML = list.map(fp => `<img onclick="$('lightboxImg').src='${toFull(fp)}';$('lightboxModal').classList.remove('hidden')" src="${toThumb(fp)}" loading="lazy" decoding="async" class="w-full h-36 rounded-xl object-cover border border-white/15 hover:border-aiCyan cursor-zoom-in bg-zinc-900">`).join('');
    } else {
      gal.className = 'flex gap-3 overflow-x-auto custom-scrollbar pb-2';
      gal.innerHTML = list.map(fp => `<img onclick="$('lightboxImg').src='${toFull(fp)}';$('lightboxModal').classList.remove('hidden')" src="${toThumb(fp)}" loading="lazy" decoding="async" class="w-24 h-32 shrink-0 rounded-xl object-cover border border-white/15 hover:border-aiCyan cursor-zoom-in bg-zinc-900">`).join('');
    }
  }

  function toggleAllPhotos() {
    showAllPhotos = !showAllPhotos;
    renderPhotos();
  }

  function setFilter(f) {
    activeFilter = f;
    document.querySelectorAll('#personFilterPills button[data-pfilter]').forEach(b => {
      b.classList.toggle('active', b.dataset.pfilter === f);
    });
    renderFilmographyGrid();
  }

  function openTitle(id, tp) {
    close();
    window.openDetails?.(id, tp);
  }

  function close() {
    stopVideo();
    const m = $('personModal');
    if (!m) return;
    m.classList.add('hidden');
    if ($('detailsModal')?.classList.contains('hidden')) {
      document.body.style.overflow = '';
    }
  }

  async function open(personId, source = 'tmdb', context = null) {
    const m = $('personModal');
    if (!m || !personId) return;
    stopVideo();
    activeSource = source;
    activeFilter = 'all';
    m.classList.remove('hidden');
    $('personLoader')?.classList.remove('hidden');
    $('personContent')?.classList.add('hidden');
    document.body.style.overflow = 'hidden';

    if (source === 'jikan') {
      await loadJikanPerson(personId);
    } else {
      await loadTmdbPerson(personId, context);
    }
  }

  async function loadSourceMovieMedia(context) {
    const wrap = $('personSourceMediaWrap');
    const photosEl = $('personSourcePhotos');
    const videosEl = $('personSourceVideos');
    if (!wrap || !context?.movieId || !context?.movieType) {
      wrap?.classList.add('hidden');
      return [];
    }
    const IMG = window.IMG || 'https://image.tmdb.org/t/p/w500';
    const ORG = window.ORG || 'https://image.tmdb.org/t/p/original';

    const mRes = await window.api?.(`/${context.movieType}/${context.movieId}?append_to_response=images,videos&include_image_language=en,null,hi,ja,ko&include_video_language=en,hi,ja,ko,null`);
    if (!mRes) {
      wrap.classList.add('hidden');
      return [];
    }

    const title = mRes.title || mRes.name || 'This Title';
    $('personSourceMediaTitle').textContent = `From "${title}" • Photos & Videos`;
    const imgs = [...(mRes.images?.backdrops || []).slice(0, 10), ...(mRes.images?.posters || []).slice(0, 8)];
    const vids = (mRes.videos?.results || []).filter(v => v.site === 'YouTube' && v.key).slice(0, 10);

    photosEl.innerHTML = imgs.length
      ? imgs.map(im => `<img onclick="$('lightboxImg').src='${ORG}${im.file_path}';$('lightboxModal').classList.remove('hidden')" src="${IMG}${im.file_path}" loading="lazy" class="h-28 w-auto shrink-0 rounded-xl object-cover border border-white/15 hover:border-aiCyan cursor-zoom-in">`).join('')
      : '<p class="text-xs text-zinc-500">No title images available.</p>';

    videosEl.innerHTML = vids.length
      ? vids.map(v => `
        <button type="button" onclick="FlixoraPerson.playVideo('${esc(v.key)}')" class="shrink-0 w-44 text-left liquid-glass rounded-xl overflow-hidden hover:border-aiCyan cursor-pointer">
          <div class="relative h-24 bg-black">
            <img src="https://img.youtube.com/vi/${encodeURIComponent(v.key)}/mqdefault.jpg" loading="lazy" class="w-full h-full object-cover">
            <span class="absolute inset-0 flex items-center justify-center bg-black/35 text-white text-lg">▶</span>
            <span class="absolute bottom-1 right-1 bg-black/80 text-[9px] text-aiCyan px-1.5 rounded">${esc(v.type)}</span>
          </div>
          <p class="p-2 text-[11px] font-semibold truncate text-white">${esc(v.name)}</p>
        </button>
      `).join('')
      : '<p class="text-xs text-zinc-500">No videos available for this title.</p>';

    if (imgs.length || vids.length) {
      wrap.classList.remove('hidden');
    } else {
      wrap.classList.add('hidden');
    }
    return vids;
  }

  async function loadTmdbPerson(id, context) {
    const IMG = window.IMG || 'https://image.tmdb.org/t/p/w500';
    const ORG = window.ORG || 'https://image.tmdb.org/t/p/original';
    const FALLBACK = window.FALLBACK_POSTER || '';

    const d = await window.api?.(`/person/${id}?append_to_response=images,tagged_images,combined_credits,external_ids&include_adult=true`);
    if (!d) {
      close();
      window.toast?.('Unable to load person details.');
      return;
    }

    const [wiki, sourceVids] = await Promise.all([
      fetchWikiExtras(d.name),
      loadSourceMovieMedia(context)
    ]);

    const profiles = (d.images?.profiles || []);
    const taggedPage1 = (d.tagged_images?.results || []);
    const totalTaggedPages = Math.min(22, d.tagged_images?.total_pages || 1);

    showAllPhotos = false;
    activePhotos = [...new Set([
      ...profiles.map(p => p.file_path),
      ...taggedPage1.map(t => t.file_path)
    ].filter(Boolean))];
    const mainPhoto = d.profile_path ? IMG + d.profile_path : (activePhotos[0] ? IMG + activePhotos[0] : FALLBACK);

    // Fetch up to 440+ actor-tagged photos in background without blocking modal open
    if (totalTaggedPages > 1) {
      const extraTaggedReqs = [];
      for (let pg = 2; pg <= totalTaggedPages; pg++) {
        extraTaggedReqs.push(window.api?.(`/person/${id}/tagged_images?page=${pg}`));
      }
      Promise.all(extraTaggedReqs).then(resList => {
        const more = resList.flatMap(r => r?.results || []).map(t => t.file_path).filter(Boolean);
        if (more.length) {
          activePhotos = [...new Set([...activePhotos, ...more])];
          renderPhotos();
        }
      }).catch(() => {});
    }
    const age = calcAge(d.birthday, d.deathday);

    // Deduplicate credits across cast & crew
    const seen = new Set();
    const castList = (d.combined_credits?.cast || []).map(c => ({ ...c, _isCrew: false }));
    const crewList = (d.combined_credits?.crew || []).map(c => ({ ...c, _isCrew: true }));
    activeCredits = [];
    [...castList, ...crewList].forEach(c => {
      const k = `${c.media_type}:${c.id}`;
      if (seen.has(k)) {
        const existing = activeCredits.find(x => `${x.media_type}:${x.id}` === k);
        if (existing && c._isCrew) existing._isCrew = true;
        return;
      }
      seen.add(k);
      const isAnimeOrDub = (c.genre_ids || []).includes(16) || /voice|dub/i.test(c.character || c.job || '');
      activeCredits.push({ ...c, _isAnimeOrDub: isAnimeOrDub });
    });
    activeCredits.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

    // Backdrop banner
    const bgPath = activeCredits.find(c => c.backdrop_path)?.backdrop_path || d.profile_path || '';
    $('personBackdrop').style.backgroundImage = bgPath ? `url(${ORG}${bgPath})` : '';

    $('personAvatar').src = mainPhoto;
    $('personName').textContent = d.name || 'Unknown';
    $('personDept').textContent = d.known_for_department || 'Cast & Crew';
    $('personAgeBadge').textContent = age !== null ? `Age: ${age}${d.deathday ? ' (Deceased)' : ''}` : 'Age: N/A';
    $('personIdBadge').textContent = d.imdb_id ? `${d.imdb_id} / #${d.id}` : `#${d.id}`;
    $('personBirthMeta').textContent = [
      d.birthday ? `Born: ${d.birthday}` : '',
      d.deathday ? `Died: ${d.deathday}` : '',
      d.place_of_birth ? `Place: ${d.place_of_birth}` : ''
    ].filter(Boolean).join(' • ') || 'Birth details unavailable';

    const extIds = d.external_ids || {};
    const links = [];
    if (d.homepage) links.push(`<a href="${esc(d.homepage)}" target="_blank" rel="noopener noreferrer" class="liquid-pill px-3 py-1 rounded-full text-[11px] font-bold text-aiCyan">Official Site ↗</a>`);
    if (extIds.instagram_id) links.push(`<a href="https://instagram.com/${encodeURIComponent(extIds.instagram_id)}" target="_blank" rel="noopener noreferrer" class="liquid-pill px-3 py-1 rounded-full text-[11px] font-bold text-pink-300">Instagram ↗</a>`);
    if (extIds.twitter_id) links.push(`<a href="https://x.com/${encodeURIComponent(extIds.twitter_id)}" target="_blank" rel="noopener noreferrer" class="liquid-pill px-3 py-1 rounded-full text-[11px] font-bold text-sky-300">X / Twitter ↗</a>`);
    $('personSocialLinks').innerHTML = links.join('');

    // Upcoming & Announced Projects
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = activeCredits.filter(c => {
      const dt = c.release_date || c.first_air_date || '';
      return dt > today;
    }).slice(0, 6);
    const upWrap = $('personUpcomingWrap');
    if (upcoming.length) {
      upWrap.classList.remove('hidden');
      $('personUpcomingGrid').innerHTML = upcoming.map(c => `
        <button type="button" onclick="FlixoraPerson.openTitle(${Number(c.id)}, '${c.media_type === 'tv' ? 'tv' : 'movie'}')" class="text-left liquid-glass rounded-xl p-2.5 hover:border-amber-400 cursor-pointer flex items-center gap-3">
          <img src="${c.poster_path ? IMG + c.poster_path : FALLBACK}" loading="lazy" class="w-12 h-16 rounded-lg object-cover shrink-0 bg-zinc-900">
          <div class="min-w-0">
            <span class="text-[9px] uppercase font-black px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300">${esc(c.release_date || c.first_air_date)}</span>
            <p class="text-xs font-bold text-white truncate mt-1">${esc(c.title || c.name)}</p>
            <p class="text-[10px] text-zinc-400 truncate">${esc(c.character || c.job || 'Upcoming')}</p>
          </div>
        </button>
      `).join('');
    } else {
      upWrap.classList.add('hidden');
    }

    // Known For
    const knownFor = activeCredits.filter(c => c.poster_path).slice(0, 4);
    const kfWrap = $('personKnownForWrap');
    if (knownFor.length) {
      kfWrap.classList.remove('hidden');
      $('personKnownForGrid').innerHTML = knownFor.map(c => `
        <button type="button" onclick="FlixoraPerson.openTitle(${Number(c.id)}, '${c.media_type === 'tv' ? 'tv' : 'movie'}')" class="text-left liquid-glass rounded-xl overflow-hidden hover:border-aiCyan cursor-pointer flex items-center gap-2.5 p-2">
          <img src="${IMG}${c.poster_path}" loading="lazy" class="w-12 h-16 rounded-lg object-cover shrink-0 bg-zinc-900">
          <div class="min-w-0">
            <p class="text-xs font-bold text-white truncate">${esc(c.title || c.name)}</p>
            <p class="text-[10px] text-aiCyan truncate">${esc(c.character || c.job || '')}</p>
            <p class="text-[10px] text-zinc-400">★ ${c.vote_average ? c.vote_average.toFixed(1) : 'NR'}</p>
          </div>
        </button>
      `).join('');
    } else {
      kfWrap.classList.add('hidden');
    }

    // Featured Videos from Known For titles (plus sourceVids)
    const vidWrap = $('personVideosWrap');
    const vidListEl = $('personVideosList');
    const topTitlesForMedia = knownFor.slice(0, 4);
    Promise.all(topTitlesForMedia.map(t => window.api?.(`/${t.media_type === 'tv' ? 'tv' : 'movie'}/${t.id}/videos`))).then(vResList => {
      const collected = [...(sourceVids || [])];
      const seenKeys = new Set(collected.map(v => v.key));
      vResList.forEach(vr => {
        (vr?.results || []).forEach(v => {
          if (v.site === 'YouTube' && v.key && !seenKeys.has(v.key)) {
            seenKeys.add(v.key);
            collected.push(v);
          }
        });
      });
      if (collected.length) {
        vidWrap.classList.remove('hidden');
        vidListEl.innerHTML = collected.slice(0, 20).map(v => `
          <button type="button" onclick="FlixoraPerson.playVideo('${esc(v.key)}')" class="shrink-0 w-44 text-left liquid-glass rounded-xl overflow-hidden hover:border-aiCyan cursor-pointer">
            <div class="relative h-24 bg-black">
              <img src="https://img.youtube.com/vi/${encodeURIComponent(v.key)}/mqdefault.jpg" loading="lazy" class="w-full h-full object-cover">
              <span class="absolute inset-0 flex items-center justify-center bg-black/35 text-white text-lg">▶</span>
              <span class="absolute bottom-1 right-1 bg-black/80 text-[9px] text-aiCyan px-1.5 rounded">${esc(v.type)}</span>
            </div>
            <p class="p-2 text-[11px] font-semibold truncate text-white">${esc(v.name)}</p>
          </button>
        `).join('');
      } else {
        vidWrap.classList.add('hidden');
      }
    }).catch(() => vidWrap.classList.add('hidden'));

    // Awards & Recognition
    const awWrap = $('personAwardsWrap');
    if (wiki.awards) {
      awWrap.classList.remove('hidden');
      $('personAwardsText').textContent = wiki.awards;
    } else {
      awWrap.classList.add('hidden');
    }

    $('personBio').textContent = d.biography || wiki.bio || 'No biography available.';

    const pDetails = [];
    if (d.also_known_as?.length) pDetails.push(['Alternative Names', d.also_known_as.slice(0, 4).join(', ')]);
    if (wiki.height) pDetails.push(['Height', wiki.height]);
    if (d.place_of_birth) pDetails.push(['Birthplace', d.place_of_birth]);
    if (d.birthday) pDetails.push(['Birthday', d.birthday]);
    $('personPersonalGrid').innerHTML = pDetails.map(p => `<div class="bg-white/5 border border-white/10 rounded-xl p-2.5"><span class="text-[10px] uppercase text-zinc-400 block">${esc(p[0])}</span><span class="font-semibold text-zinc-100">${esc(p[1])}</span></div>`).join('');

    const studyWrap = $('personStudyWrap');
    if (wiki.study) {
      studyWrap.classList.remove('hidden');
      $('personStudyText').textContent = wiki.study;
    } else {
      studyWrap.classList.add('hidden');
    }

    const houseWrap = $('personHouseWrap');
    if (wiki.residence) {
      houseWrap.classList.remove('hidden');
      $('personHouseText').textContent = wiki.residence;
    } else {
      houseWrap.classList.add('hidden');
    }

    renderPhotos();

    const movieCount = activeCredits.filter(c => c.media_type === 'movie').length;
    const tvCount = activeCredits.filter(c => c.media_type === 'tv').length;
    const animeDubCount = activeCredits.filter(c => c._isAnimeOrDub).length;
    const adultCount = activeCredits.filter(c => c.adult).length;

    $('personStatsGrid').innerHTML = [
      ['Total Works', activeCredits.length],
      ['Movies', movieCount],
      ['TV / Web Series', tvCount],
      ['Anime / Dubbed', animeDubCount]
    ].map(s => `<div class="bg-black/40 border border-white/15 rounded-xl p-2.5 text-center"><p class="text-[10px] uppercase text-zinc-400">${s[0]}</p><p class="text-base font-black text-aiCyan mt-0.5">${s[1]}</p></div>`).join('');

    $('personAdultFilterBtn')?.classList.toggle('hidden', adultCount === 0);
    setFilter('all');

    $('personLoader')?.classList.add('hidden');
    $('personContent')?.classList.remove('hidden');
    $('personContent').scrollTop = 0;
  }

  async function loadJikanPerson(id) {
    const FALLBACK = window.FALLBACK_POSTER || '';
    try {
      const [pRes, imgRes] = await Promise.all([
        fetch(`https://api.jikan.moe/v4/people/${encodeURIComponent(id)}/full`),
        fetch(`https://api.jikan.moe/v4/people/${encodeURIComponent(id)}/pictures`)
      ]);
      const d = pRes.ok ? (await pRes.json())?.data : null;
      const pics = imgRes.ok ? ((await imgRes.json())?.data || []) : [];
      if (!d) {
        close();
        window.toast?.('Unable to load voice actor details.');
        return;
      }

      const bday = d.birthday ? d.birthday.slice(0, 10) : '';
      const age = calcAge(bday, null);
      $('personBackdrop').style.backgroundImage = d.images?.jpg?.image_url ? `url(${d.images.jpg.image_url})` : '';
      $('personAvatar').src = d.images?.jpg?.image_url || FALLBACK;
      $('personName').textContent = d.name || 'Unknown';
      $('personDept').textContent = 'Voice Actor / Dubbing Artist (MAL)';
      $('personAgeBadge').textContent = age !== null ? `Age: ${age}` : 'Age: N/A';
      $('personIdBadge').textContent = `MAL-${d.mal_id}`;
      $('personBirthMeta').textContent = bday ? `Born: ${bday}` : 'Birth details unavailable';
      $('personSocialLinks').innerHTML = d.website_url ? `<a href="${esc(d.website_url)}" target="_blank" rel="noopener noreferrer" class="liquid-pill px-3 py-1 rounded-full text-[11px] font-bold text-aiCyan">Official Site ↗</a>` : '';
      $('personSourceMediaWrap').classList.add('hidden');
      $('personVideosWrap').classList.add('hidden');
      $('personUpcomingWrap').classList.add('hidden');
      $('personKnownForWrap').classList.add('hidden');
      $('personAwardsWrap').classList.add('hidden');
      $('personPersonalGrid').innerHTML = '';
      $('personBio').textContent = d.about || 'No biography available.';
      $('personStudyWrap').classList.add('hidden');
      $('personHouseWrap').classList.add('hidden');

      showAllPhotos = false;
      activePhotos = pics.map(p => p.jpg?.image_url).filter(Boolean);
      renderPhotos();

      const seen = new Set();
      activeCredits = (d.voices || []).filter(v => {
        const mid = v.anime?.mal_id;
        if (!mid || seen.has(mid)) return false;
        seen.add(mid);
        return true;
      }).map(v => ({
        id: v.anime.mal_id,
        media_type: 'jikan',
        title: v.anime.title,
        poster_path: v.anime.images?.jpg?.large_image_url || v.anime.images?.jpg?.image_url || '',
        character: `${v.character?.name || ''} (${v.role || 'Voice'})`,
        _isAnimeOrDub: true
      }));

      $('personStatsGrid').innerHTML = [
        ['Total Voice Roles', activeCredits.length],
        ['Anime / Dubbed', activeCredits.length],
        ['MAL Favorites', (d.favorites || 0).toLocaleString()],
        ['Source', 'MAL']
      ].map(s => `<div class="bg-black/40 border border-white/15 rounded-xl p-2.5 text-center"><p class="text-[10px] uppercase text-zinc-400">${s[0]}</p><p class="text-base font-black text-aiCyan mt-0.5">${s[1]}</p></div>`).join('');

      $('personAdultFilterBtn')?.classList.add('hidden');
      setFilter('all');

      $('personLoader')?.classList.add('hidden');
      $('personContent')?.classList.remove('hidden');
      $('personContent').scrollTop = 0;
    } catch {
      close();
      window.toast?.('Unable to load voice actor details.');
    }
  }

  return {
    open,
    close,
    setFilter,
    toggleAllPhotos,
    openTitle,
    playVideo,
    stopVideo
  };
})();
