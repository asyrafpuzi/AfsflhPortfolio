# ArtaSuflet admin editor setup

The website now supports a real online editor. It uses a server-side Supabase Edge Function for the passcode gate, Postgres for editable portfolio content, and Supabase Storage for replacement images.

## One-time setup

1. Create a Supabase project.
2. Open **SQL Editor**, paste `supabase-schema-v2.sql`, and run it.
3. Deploy the `portfolio-admin` Edge Function from `supabase/functions/portfolio-admin/index.ts`.
4. In **Edge Functions → Secrets**, create `PORTFOLIO_ADMIN_PASSCODE` with your private admin passcode.
5. Deploy the complete folder, including `supabase-config.js` and `admin-editor.js`.

The footer credit opens the admin sign-in. Enter the passcode, then click visible text to edit it, click an image to upload a replacement, and use the Services/Projects manager to add, edit, delete, and replace images. **SAVE ONLINE** publishes changes for every visitor and device.

The passcode is verified server-side. Do not move it into browser JavaScript or put Supabase service credentials in this website.
