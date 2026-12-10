# RePlate REST API Reference

Base URL: `/api`

## Health & Configuration
- `GET /api/health` — Returns server status, timezone (`Asia/Colombo`), and whether `geminiConfigured`, `firebaseConfigured`, and `mapsConfigured` are active.

## Authentication
- `GET /api/auth/demo-accounts` — Lists safe public metadata for demonstration accounts (when demo mode is enabled).
- `POST /api/auth/demo-login` — Signs in to a seeded demo account (`{ userId }`).
- `POST /api/auth/register` — Registers a `donor`, `receiver`, or `volunteer` (`admin` returns `403`).
- `POST /api/auth/login` — Authenticates with `{ email, password }`.
- `POST /api/auth/google` — Exchanges a verified Firebase Google `idToken` for a RePlate session. Include the existing RePlate `password` to connect a matching password account. New Google users complete `/api/auth/register` with the ID token and profile fields.
- `POST /api/auth/logout` — Revokes the supplied RePlate session.
- `POST /api/auth/forgot-password` — Queues a reset link for an eligible password account using `{ email }`. Returns a generic response.
- `POST /api/auth/reset-password` — Exchanges `{ token, password }` for a password update and revokes older sessions.
- `GET /api/auth/me` — Returns current authenticated user profile.
- `PATCH /api/auth/me` — Updates profile, language, volunteer availability, or accessibility preferences.
- `DELETE /api/auth/me` — Permanently deletes current user account.

## Donations & Food Safety
- `GET /api/donations` — Lists eligible non-expired donations (supports `q`, `city`, `category`, `vegetarianOnly`, `delivery`, `lat`, `lng`, `maxDistanceKm`). Automatically expires stale listings and strips private `exactAddress` for public viewers.
- `GET /api/donations/:id` — Returns single donation details (reveals `exactAddress` only to donor, approved receiver, assigned volunteer, or admin).
- `POST /api/donations` — Publishes an eligible donation with a mandatory safety declaration (`donor` or `admin`). Supply ISO 8601 deadlines with `Z` or a numeric UTC offset. RePlate stores the deadlines in UTC and applies the same configured minimum collection window at creation and in the public list. A shorter window returns `400` with `COLLECTION_WINDOW_TOO_SHORT`.
- `PATCH /api/donations/:id` — Updates or withdraws a donation (blocks quantity reductions below allocated amounts).
- `POST /api/donations/upload-image` — Uploads JPEG/PNG/WebP image (max 5 MB).
- `POST /api/donations/:id/report-safety` — Submits a food safety incident report.

## Requests & Deliveries
- `GET /api/requests` — Lists requests scoped to current user role.
- `POST /api/requests` — Submits a food request (`receiver` or `admin`).
- `POST /api/requests/:id/approve` — Transactional reservation (`donor` or `admin`).
- `POST /api/requests/:id/reject` — Declines pending request.
- `POST /api/requests/:id/cancel` — Cancels request and restores reserved quantity if previously approved.
- `POST /api/requests/:id/confirm-receipt` — Confirms food receipt and records verified `ImpactRecord`.
- `GET /api/deliveries` — Lists deliveries scoped to participant.
- `POST /api/deliveries/:id/accept` — Volunteer accepts assignment.
- `POST /api/deliveries/:id/status` — Enforces delivery transitions. The assigned volunteer enters the donor's pickup code to mark collection and the receiver's delivery code to mark drop-off. Volunteer responses omit both codes.

## Google Gemini AI & Voice
- `GET /api/ai/status` — Reports real Gemini & Maps configuration status.
- `POST /api/ai/scan-food` — Multimodal food image analysis (`gemini-4-hydrogen`).
- `GET /api/ai/smart-match/:donationId` — Safety-first receiver ranking + Gemini explanation.
- `POST /api/ai/translate` — Dynamic trilingual translation preserving safety context.
- `GET /api/ai/waste-forecast` — Statistical surplus forecast + Gemini recommendations.
- `POST /api/ai/voice/chat` — Trilingual voice assistant with Gemini function calling.
- `POST /api/ai/voice/tts` — Speech synthesis via `gemini-3.8-flash-tts`.
- `POST /api/ai/voice/transcribe` — Audio transcription via `gemini-3.5-transcribe`.

## Analytics & Administration
- `GET /api/analytics/public` — Aggregated impact stats, trends, category/city breakdowns.
- `GET /api/analytics/export.csv` — Downloads CSV impact report.
- `GET /api/analytics/search?q=...` — Role-scoped global search.
- `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all`
- `GET /api/admin/overview`, `GET /api/admin/users`, `PATCH /api/admin/users/:id`, `GET /api/admin/safety-reports`, `PATCH /api/admin/safety-reports/:id`, `GET /api/admin/audit-logs`, `GET /api/admin/ai-activity`, `GET /api/admin/settings`, `PATCH /api/admin/settings`
