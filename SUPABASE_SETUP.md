# ArtaSuflet admin editor setup

The website now supports a real online editor. It uses Supabase Auth for the admin sign-in, Postgres for editable portfolio content, and Supabase Storage for replacement images.

## One-time setup

1. Create a Supabase project.
2. In **Authentication → Users**, create the admin email and password for the editor.
3. Open **SQL Editor**, paste all of `supabase-schema.sql`, and run it.
4. Add your admin user to the allowlist by running this query with your real email:

   ```sql
   insert into public.portfolio_admins (user_id)
   select id from auth.users where email = 'your-admin-email@example.com';
   ```

5. Copy the project URL and the browser-safe **publishable key** into `supabase-config.js`.
6. Deploy the complete folder, including `supabase-config.js` and `supabase-editor.js`.

The footer credit opens the admin sign-in. After authentication, click visible text to edit it, click an image to upload a replacement, click a project tile to edit its title and description, and click a social/navigation link to change its URL. **SAVE ONLINE** publishes changes for every visitor and device.

Do not put a Supabase service-role key in this website. The publishable key is safe for browser use because the database and storage policies protect the content.
