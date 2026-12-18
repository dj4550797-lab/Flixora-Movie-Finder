<div align="center">

# FLIXORA
### Movie ID Finder & Entertainment Discovery

Discover. Explore. Identify.

![Version](https://img.shields.io/badge/version-2.0.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E)
![Node.js](https://img.shields.io/badge/Node.js-18+-339933)
![Supabase](https://img.shields.io/badge/Supabase-Database-3FCF8E)
![Status](https://img.shields.io/badge/status-Active%20Development-blue)

[Features](#features) •
[Installation](#getting-started) •
[Architecture](#architecture) •
[Contributing](CONTRIBUTING.md)

**Developed by Tejasvi Gupta — Flixora**

</div>

---

## Overview

Flixora Movie Finder is an open-source entertainment
discovery and metadata exploration platform designed
to help users discover movies, television shows,
anime, Indian television and Korean dramas.

The project combines movie identification,
intelligent search, cinematic interfaces,
interactive 3D animations and a Material 3
administration console.

## Features

### Entertainment Discovery

- Movies and television discovery
- Anime and Korean drama categories
- Indian television content
- Trending and genre-based collections
- Smart search and recent search history
- IMDb and TMDB ID lookup and copying
- Similar titles and recommendations

### Detailed Media Information

- Cast and crew information
- Trailers and media galleries
- Ratings and reviews
- Regional OTT availability
- Original and dubbed languages
- Movie budgets and revenue information
- Television seasons and episodes
- Wikipedia plot integration
- Media sharing

### Interactive Experience

- Cinematic animated introduction
- Interactive 3D characters
- Three.js and GSAP animations
- YouTube trailer integration
- Reduced-motion support
- Material 3 administration interface

### Backend and Administration

- Node.js API proxy
- Supabase authentication
- PostgreSQL database
- Row Level Security policies
- Admin role management
- Audit logging architecture
- Regression testing

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML, Tailwind CSS, JavaScript |
| Backend | Node.js |
| Database | PostgreSQL |
| Authentication | Supabase Auth |
| Database Security | Supabase RLS |
| 3D Rendering | Three.js |
| Animation | GSAP |
| Media Metadata | TMDB |
| Trailer Integration | YouTube IFrame API |
| Deployment | Vercel / Static Hosting |
| Testing | Node.js Regression Tests |

## Architecture

```mermaid
flowchart TD
    A[User Interface] --> B[JavaScript Application]
    B --> C[Node.js API Proxy]
    C --> D[External Metadata APIs]
    B --> E[Supabase Auth]
    E --> F[PostgreSQL and RLS]
    G[Admin Console] --> E
    B --> H[Three.js and GSAP]
```

## Project Structure

```text
Flixora-Movie-Finder/
├── animations/
├── api/
├── js/
├── supabase/
│   └── migrations/
├── tests/
├── index.html
├── admin.html
├── animation.html
├── server.js
├── supabase-config.js
├── package.json
├── vercel.json
├── DEPLOYMENT.md
├── FEATURE_INVENTORY.md
├── CONTRIBUTING.md
├── SECURITY.md
├── CODE_OF_CONDUCT.md
└── LICENSE
```

## Getting Started

### Prerequisites

- Node.js 18 or newer
- Git
- Modern web browser
- Supabase project for backend features

### Installation

```bash
git clone https://github.com/dj4550797-lab/Flixora-Movie-Finder.git
cd Flixora-Movie-Finder
npm install
npm start
```

Open the local address reported by the server.

### Database Configuration

1. Create a Supabase project.
2. Apply the SQL migration located in
   `supabase/migrations/001_flixora_extensions.sql`.
3. Configure Supabase Authentication.
4. Update `supabase-config.js` with your project's
   public URL and publishable key.
5. Configure administrator permissions.

Never expose service-role keys or private credentials.

See [Deployment Guide](DEPLOYMENT.md) for details.

## Testing

Run the regression test suite:

```bash
npm test
```

## Security

The project uses Supabase Auth and PostgreSQL RLS
as part of its authorization architecture.

Security reports should be submitted privately.

Read our [Security Policy](SECURITY.md).

## Roadmap

- Improved automated testing
- Accessibility improvements
- Performance optimization
- Expanded documentation
- Improved API reliability
- Community-driven enhancements

## Contributing

Contributions are welcome.

Please review:

- [Contribution Guidelines](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Open Issues](https://github.com/dj4550797-lab/Flixora-Movie-Finder/issues)

## Third-Party Credits

- TMDB — Entertainment metadata
- YouTube — Trailer integration
- Wikipedia — Plot information
- Three.js — 3D rendering
- GSAP — Animation
- Supabase — Backend infrastructure

"Character Animations" by
[vinish.dev](https://vinish.dev/free-3d-models/character-animations/),
licensed under CC BY 4.0.

See [Animation Credits](animations/CREDITS.txt)
and [Animation License](animations/LICENSE.txt).

Third-party assets, trademarks, posters, trailers
and metadata remain subject to their respective
licenses and terms.

## License

Original project code is available under the
[MIT License](LICENSE).

This license does not replace the licenses of
third-party assets or external services.

## Maintainer

**Tejasvi Gupta**

Developer — Flixora

[GitHub Profile](https://github.com/dj4550797-lab)

---

<div align="center">

**FLIXORA**

Built for entertainment discovery.

Made by Flixora.

</div>
