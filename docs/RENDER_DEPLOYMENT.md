# Render deployment

Use Docker, repository root build context, `./Dockerfile`, and the `main` branch.
The root multi-stage Dockerfile builds the client and serves it with FastAPI on
Render's PORT. API calls use the same origin; do not point production at localhost.
Client route refreshes return index.html; missing API and asset paths stay 404.

Required environment variables:
- SUPABASE_URL and SUPABASE_ANON_KEY: existing public project URL/publishable key;
  used by the client build and server token verification. Never use a service-role key.
- ADMIN_USERNAME and ADMIN_PASSWORD: runtime-only owner credentials. Enter privately.
- DATABASE_URL: persistent PostgreSQL connection for production account saves.

Allow `https://sign-bridge-ai-jhc7.onrender.com/login` in Supabase Auth redirect URLs.
Use the production origin as Site URL. Keep localhost redirects if development continues.

Free Render local storage is ephemeral: SQLite, trained videos and model files do
not survive all restarts/redeploys. Durable database and private object storage are
required before treating this as a production training service. No paid upgrade
was selected in this repair.

Mobile speech: Start Camera primes a reusable media player during the user's tap.
Common phrases use shipped recordings; custom text needs a compatible installed
voice. Browsers can still require a fresh playback gesture. A physical phone test
is required; desktop emulation does not prove audible playback on iOS/Android.

## Approved vocabulary seed

The runtime can restore `/etc/secrets/signbridge-model.gz.b64` when no published
model exists. It is a base64-encoded gzip JSON vocabulary, uploaded privately to
Render rather than committed to GitHub. The current deployment copy retains all
13 labels and 131 clips with landmarks rounded to four decimals to fit Render's
500 KiB Docker per-secret limit (and 1 MB total secret-file limit). Comparison against the original clips changed no
predicted labels; maximum confidence difference was 0.000050. This comparison
is not a real-world accuracy test. The original local model and videos are intact.
The seed is restored after ephemeral restarts; newer training still requires
durable storage and an updated deployment seed to survive redeployment.

### Durable personal account saves

Apply `supabase/migrations/20261130_account_saves.sql` once in the project's SQL editor before deploying the cloud-saves client. This creates a per-user JSON preferences table, row-level policies, and an atomic patch function. Signed-in clients use their own Supabase session; no service-role key is shipped. Existing backend saves migrate on first load only when no cloud row exists. Read failures stop loading instead of replacing cloud data with empty defaults.

This persists profiles, favorites, learning progress and personal sign templates across Render redeploys. Owner training videos and newly published owner models still require durable backend storage; the existing Render model seed restores only the packaged published vocabulary.
