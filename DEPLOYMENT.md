# Deployment Guide

Flixora Movie Finder v2.0.0

## Requirements

- Node.js 18+
- Git
- Supabase account
- Modern web browser

## Local Development

```bash
git clone https://github.com/dj4550797-lab/Flixora-Movie-Finder.git
cd Flixora-Movie-Finder
npm install
npm start
```

Use the local URL reported by the server.

Serve the application over HTTP or HTTPS.
Opening index.html through file:// may prevent
3D models and API requests from loading correctly.

## Supabase Setup

1. Create a Supabase project.
2. Open the SQL Editor.
3. Run the following migration:

   [Database Migration](supabase/migrations/001_flixora_extensions.sql)

4. Open Authentication > Users.
5. Create an administrator account.
6. Copy the administrator's authentication UUID.
7. Run the following SQL with your own values:

```sql
insert into public.admin_users (user_id, email, role)
values ('<AUTH_USER_UUID>', 'admin@example.com', 'super_admin');
```

8. Open the project API settings.
9. Copy the public project URL and publishable key.
10. Update `supabase-config.js`.

Never include private server keys in frontend files.

## Vercel Deployment

1. Sign in to Vercel.
2. Import the GitHub repository.
3. Review the existing vercel.json configuration.
4. Configure required server environment variables.
5. Deploy the project.
6. Verify frontend and API functionality.

## Static Hosting

The frontend can be hosted on:

- GitHub Pages
- Cloudflare Pages
- Netlify

Node.js backend features require a compatible
backend deployment. Static hosting alone cannot
execute server.js.

## Regression Testing

```bash
npm test
```

## Deployment Checklist

- [ ] Database migration applied
- [ ] Public client configuration updated
- [ ] Admin authentication verified
- [ ] RLS policies verified
- [ ] API endpoints working
- [ ] Regression tests passing
- [ ] No private credentials exposed
- [ ] HTTPS enabled
- [ ] Third-party attribution preserved

## Troubleshooting

Check browser developer tools, server logs,
Supabase logs and deployment logs when diagnosing
application errors.

For security concerns, follow SECURITY.md.

---

Maintained by Tejasvi Gupta — Flixora.
