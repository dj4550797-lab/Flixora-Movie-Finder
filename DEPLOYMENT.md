# Flixora Movie ID Finder — Deployment & Setup Instructions

## 1. Supabase Backend Setup
1. Create a new project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase Dashboard and run [001_flixora_extensions.sql](file:///p:/Flixora-Movie-Finder-main/supabase/migrations/001_flixora_extensions.sql).
3. In **Authentication → Users**, create your admin user (email + password).
4. In the **SQL Editor**, grant admin role to that user:
   ```sql
   insert into public.admin_users (user_id, email, role)
   values ('<AUTH_USER_UUID>', 'admin@example.com', 'super_admin');
   ```
5. Open **Project Settings → API** and copy:
   - **Project URL** (`https://<project-ref>.supabase.co`)
   - **anon public key** (NEVER use `service_role` in frontend code)
6. Paste those two values into [supabase-config.js](file:///p:/Flixora-Movie-Finder-main/supabase-config.js).

## 2. Static Hosting / Local Serving
Because the 3D GLB models (`animations/mannequin-man.glb` and `animations/mannequin-woman.glb`) are loaded via `GLTFLoader` (`fetch`/`XHR`), serve the project over HTTP/HTTPS (not `file://`):
```powershell
npx serve p:\Flixora-Movie-Finder-main
```
or deploy directly to GitHub Pages, Vercel, Netlify, or Cloudflare Pages.

## 3. Running Regression Tests
```powershell
node p:\Flixora-Movie-Finder-main\tests\regression.test.js
```
