# Flixora Movie ID Finder — Feature Inventory & Architecture Baseline

## 1. Original Project Structure
- `Index.html` (3,123 lines): Single-file static web application (HTML + Tailwind CSS CDN + Vanilla JS).
- `animation.html` (62,244 bytes): Standalone Three.js + GSAP fullscreen intro/animation experience used by the "Watch Me" modal.
- `animations/`:
  - `mannequin-man.glb` (3,316,172 bytes, 65 Mixamo bones, 36 animation clips)
  - `mannequin-woman.glb` (3,300,764 bytes, 65 Mixamo bones, 36 animation clips)
  - `LICENSE.txt` (CC BY 4.0 by vinish.dev)
  - `CREDITS.txt`
  - `README.txt`
  - `previews/mannequin-man.webp`, `previews/mannequin-woman.webp`
- Backup created at: `_backup_original/`

## 2. Existing Features & Selectors Inventory
1. **Cinematic Intro & Swarm Engine (`#introOverlay`, `#swarmCanvas`, `IntroController`, `SwarmEngine`)**:
   - 4-stage intro: Logo Fall (`#stageLogoFall`), Paper Reveal (`#stagePaperReveal`), Resource Loader (`#stageLoading`), Swarm Build (`#swarmCanvas`).
   - Respects `prefers-reduced-motion: reduce`.
   - Skip button `#skipIntroBtn` calls `IntroController.skip()`.
2. **Header & Navigation (`#mainHeader`, `#mainNav`, `.nav-link`)**:
   - Pages via `openPage(p)`: `home`, `movie`, `tv`, `indiantv`, `anime`, `kdrama`.
   - Search Bar (`#headerSearchWrap`, `#searchInput`, `#searchSuggestBox`, `#recentSearchList`, `#clearSearchBtn`, `#clearAllRecentBtn`).
   - Smart search (`parseSmartSearch`, `runSearch`, `fetchSearchPages`, `loadMoreSearch`) + recent searches persisted in `localStorage` (`fx_recent_searches`).
3. **Homepage Hero Section (`#heroSection`)**:
   - Elements: `#heroBgImg`, `#heroTrailerWrap` (contains `#heroYtPlayer` iframe), `#heroSoundBtn` (`toggleHeroSound()`), `#heroBadge`, `#heroTitle`, `#heroOverview`, `#heroButtons` ("VIEW AI INSIGHTS"), `#watchMeBtn` (`openWatchMe()`), `#heroNavPill` (`changeHeroSlide(-1/1)`, `#heroCounter`).
   - YouTube IFrame API (`onYouTubeIframeAPIReady`, `attachHeroYtPlayer`, `loadHeroKey`, `playHero`, `advanceHeroTrailerKey`, `checkYtPlayable` via oEmbed).
   - Auto-rotates slides on video end (`e.data === 0`) or 6.5s fallback timer (`fbTmr`).
4. **Content Rows & Dedicated Views (`#homeView`, `#rowsContainer`, `#dedicatedView`, `#dedRowsWrap`, `#seeAllWrap`)**:
   - `HOME_R` (23 rows including `#homeTop10` auto-scroll, Indian TV, Anime, Trending K-Dramas, Top K-Dramas, Genres).
   - `DED` (dedicated category rows for `movie`, `tv`, `indiantv`, `anime`, `kdrama` with "See All ›").
   - Card shapes: `portrait`, `rank`, `wide`, `slant`, `chamfer`, `arch`, `leaf`.
5. **Details Modal (`#detailsModal`, `openDetails(id, tp)`, `closeModal()`)**:
   - TMDB `append_to_response=credits,videos,external_ids,watch/providers,release_dates,content_ratings,images,reviews,recommendations,similar,translations,keywords`.
   - IMDb / TMDB ID copy (`copyPrimaryId`), Share (`shareCurrentMedia`), Wikipedia plot (`loadWiki`), OTT & region selector (`setupOtt`, `renderOttProviders`), Cast & Crew, Trailer carousel & fallback (`playModVid`, `playFirstValidModVid`, `playFallbackSimilarTrailer`), Gallery lightbox (`#lightboxModal`), Technical specs (Budget/Revenue or Seasons/Episodes), Reviews (`drawRevs`, `loadAllReviews`), Dubbed/Original languages (`drawDubs`), Similar titles (`drawSim`, `refreshSimilar`).
6. **Watch Me Fullscreen Modal (`#watchMeModal`, `#watchMeFrame`, `openWatchMe()`, `closeWatchMe()`)**:
   - Loads `FLIXORA_ASSETS.watchMeUrl`, pauses Hero trailer while open, auto-closes on `postMessage('flixora-watchme-done')` or `Escape`.

## 3. Architectural Conflicts & Resolutions
1. **No Existing Backend / Database / Admin Panel / Auth**:
   - **Resolution**: Integrate **Supabase** (`@supabase/supabase-js` v2 CDN) with a complete PostgreSQL schema & Row Level Security (RLS) migration (`supabase/migrations/001_flixora_extensions.sql`). All privileged writes and restricted content checks are enforced server-side via Supabase Auth + RLS policies (`is_admin()`), using only the public `anon` key in the frontend (never `service_role`).
2. **3D Character Assets**:
   - **Resolution**: Use `animations/mannequin-man.glb` (Max) and `animations/mannequin-woman.glb` (Mia) already present in the workspace, preserving `vinish.dev` CC BY 4.0 attribution (`LICENSE.txt` / `CREDITS.txt`), combined with procedural Mixamo bone animations for expressions/gestures not present as standalone clips (eye-covering, peeking, bumping, panel-building).
