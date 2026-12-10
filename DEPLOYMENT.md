# RePlate deployment checklist

## Local Windows development
1. Extract the clean archive into a new folder; preserve your original project and database separately.
2. Run `npm ci` using Node.js 24.12 or newer in the Node 24 release line and npm 10 or newer. Install dependencies separately on each platform.
3. Copy `.env.example` to `.env`. Replace GEMINI_API_KEY with a newly generated Gemini Developer API key from Google AI Studio. Keep the key private. Generate a random SESSION_SECRET using `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
4. Keep NODE_ENV=development and PORT=4000 for local development. Run `npm run dev`. Open http://localhost:5173. Open http://localhost:4000/api/health and check Gemini status.
5. Run `npm test` and `npm run build` before deployment. Tests now use isolated temporary storage and an empty Gemini key instead of resetting the live local database.

## Firebase Google Sign-In

Enable Google under Firebase Authentication's **Sign-in method** and authorize `localhost` for development. On Render, authorize the actual service hostname and any custom hostname. Use Firebase Web values from the same project as the server service account. Restart the local Vite and API processes after editing `.env`. On Render, redeploy after changing `VITE_FIREBASE_*` values so Vite includes them in the browser build. [Firebase Google Sign-In setup](https://firebase.google.com/docs/auth/web/google-signin)

Set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` in the local server's `.env` and in Render's service environment. They correspond to `project_id`, `client_email`, and `private_key` in the service account configuration. Keep the private key server-side. The service account needs `firebaseauth.users.get` to check revocation and disabled accounts. Firebase Authentication Viewer includes that read permission. [Firebase Admin token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens) · [Firebase Authentication IAM roles](https://docs.cloud.google.com/iam/docs/roles-permissions/firebaseauth)

**Continue with Google** is available on both sign-in and registration pages. If setup is incomplete, selecting the button explains whether the Web or Admin configuration needs attention. For an existing email/password account, enter the RePlate email and password on the login page and select **Continue with Google** to link the account. New Google users complete the existing registration wizard and choose donor, receiver, or volunteer.

## Render Web Service

1. Push the clean source and lockfile to a private Git repository. Keep `.env`, `node_modules`, compiled files, `server/data/db.json`, and user uploads outside the repository. The supplied `.gitignore` excludes them.
2. Create or update a Render Blueprint. `render.yaml` configures one paid Starter service on Node 24 and a 1 GB disk at `/var/data/replate`. Retain the existing disk and both configured directories when updating a service. A new disk starts empty. To move an existing deployment, back up and migrate the JSON file and uploads together before admitting traffic. The build runs `npm ci --include=dev && npm run build`, the start command runs `npm start`, and Render probes `/api/health`. [Render Blueprint reference](https://render.com/docs/blueprint-spec) · [Persistent disks](https://render.com/docs/disks)
3. Set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of 12–128 characters for first-time bootstrap. Preserve the existing `SESSION_SECRET` when updating a service. New services receive a generated secret. Render supplies `PORT` and `RENDER_EXTERNAL_URL`. Use `PUBLIC_APP_URL` for password-reset links on a custom HTTPS domain. Set `CLIENT_ORIGIN` only if the frontend uses a separate origin.
4. Add `GEMINI_API_KEY` in Render. Set `GEMINI_MODEL` or `GEMINI_FALLBACK_MODELS` if managing model access explicitly. Sinhala voice chat starts with `gemini-3.5-flash-lite` and uses the configured fallback list for alternatives when provided. It skips recently failed models when an alternative is available. Other Gemini paths select compatible models from the project catalog on temporary failures. Shared project quotas can affect multiple models. [Gemini model catalog](https://ai.google.dev/api/models)
5. Follow the Firebase setup above. Render accepts `FIREBASE_PRIVATE_KEY` as a PEM with literal or escaped newlines. Set `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID` before building.
6. Verify a sender domain in Resend, disable link tracking for that domain, and set the server-only `RESEND_API_KEY` and `PASSWORD_RESET_FROM` in Render. The sender may be formatted as `RePlate <accounts@example.org>`. Google-only accounts recover access through Google. [Resend Email API](https://resend.com/features/email-api)
7. Enter private keys only in server environment settings. Vite exposes all `VITE_*` values to browsers. Restrict the optional `VITE_GOOGLE_MAPS_API_KEY` to the deployed HTTP referrers and Maps APIs. For an existing Blueprint, add any missing `sync: false` values manually in the dashboard.
8. On the deployed origin, check HTTPS, a frontend deep link, `/api/health`, sign-in, password recovery into a test inbox, and a test handoff. Test Gemini chat, scanning, synthesis and transcription with the deployed key. Maintain backups of both disk directories.

On production startup, bootstrap creates the configured administrator only when the disk has no usable non-demo administrator. It rejects an email that conflicts with an existing account. Production disables demo sign-in. Keep one app instance with the JSON store.

## Railway data and uploads

RePlate writes accounts and donations to `db.json` under `REPLATE_DATA_DIR`, and donation photos under `REPLATE_UPLOADS_DIR`. Without those settings, the paths are `server/data` and `server/uploads` relative to the runtime working directory. The Render disk configuration in this repository applies to Render.

In the Railway service, check that the resolved runtime paths for both directories sit under the attached volume’s mount path. Railway reports that path through `RAILWAY_VOLUME_MOUNT_PATH`. Keep the service on one replica with the JSON store. Back up the existing database and uploads before mounting a new volume or changing either data path. Copy the existing files to the chosen volume directories before starting RePlate against those paths. An empty directory causes first-start initialization. [Railway volume mount and runtime settings](https://docs.railway.com/volumes)

For a missing listing, check the affected donor’s `GET /api/donations?mine=true` result or the admin donation monitor. Compare the saved status, remaining quantity, safety confirmation, and both deadlines with the public `GET /api/donations` response and the configured minimum collection window. Check the mounted path before attributing an empty public list to lost data.

## Local verification

Node 24 passed a clean dependency install, the production build, all 28 automated tests, and 50 HTTP method and route checks. Both dependency audits reported zero known vulnerabilities. The Blueprint passed Render's published JSON schema. The local Render-style smoke test covered asset delivery, CORS, disabled demo sign-in, administrator and donor permissions, and account and upload persistence across restart.

Chromium checks covered login, registration, logout, mobile password recovery with a test mail sender, donor publishing and approval, receiver requests and receipt confirmation, verified volunteer handoffs, and administrator moderation. Eight routes, including all four dashboards, passed layout checks at 320, 390, and 430 px. The configured Gemini key successfully fell back from `gemini-3.1-flash-lite` to `gemini-3.5-flash-lite` for text, translation, and image scanning. Speech synthesis, transcription, and Live token issuance also passed with synthetic inputs.

See [known limitations](docs/LIMITATIONS.md) for external-service and hardware-dependent checks.
