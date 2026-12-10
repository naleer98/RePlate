# RePlate — Less Waste. Less Hunger.

An AI-powered, trilingual (**English**, **தமிழ்**, **සිංහල**) food rescue and redistribution web application built for Sri Lanka and the **AI Kasthiram** competition.

RePlate connects restaurants, hotels, bakeries, supermarkets, and households with verified charitable organizations, community centres, and delivery volunteers—combining **Google Gemini AI**, mandatory food safety governance, and accessible voice interaction.

---

## UN Sustainable Development Goals Supported

- **SDG 2 — Zero Hunger**: Directing edible surplus meals to vulnerable communities.
- **SDG 10 — Reduced Inequalities**: Voice-first trilingual access in English, Tamil, and Sinhala.
- **SDG 12 — Responsible Consumption and Production**: Surplus tracking and statistical waste forecasting.
- **SDG 13 — Climate Action**: Diverting food from landfills with transparent estimated CO₂e tracking.
- **SDG 17 — Partnerships for the Goals**: Coordinating donors, charities, and volunteers on one platform.

---

## Core Features

- **Original Brand & Design System**: Preserves the original RePlate logo, Forest Green (`#205B32`), Fresh Green (`#459B43`), Golden Orange (`#F5A623`), and Warm Cream (`#FFF8EC`) palette with WCAG 2.2 AA accessibility controls (high-contrast mode, adjustable text size, reduced motion).
- **Animated Splash Screen**: Session-scoped welcome screen with real backend initialization, `English | தமிழ் | සිංහල` language switching, functional **Skip** and **Get Started** actions, and retry handling.
- **Responsive Trilingual UI**: Space-aware header and mobile-first layouts tested across mobile (`320px+`), tablet (`768px+`), laptop (`1024px–1439px`), and desktop (`1440px+`) using `Inter`, `Noto Sans Tamil`, and `Noto Sans Sinhala`.
- **Four Protected Roles**: Food Donor, Food Receiver, Delivery Volunteer, and Administrator (self-registration as `admin` is blocked on both frontend and backend).
- **Mandatory Food Safety Management**: Preparation date/time, storage condition & temperature, packaging, ingredients, known allergens, collection and safe-use deadlines, automated expiration of stale listings, and incident reporting.
- **Google Gemini Integration (`@google/genai`, Server-Side Only)**:
  - **AI Food Scanner** (`gemini-4-hydrogen`): Multimodal photo analysis suggesting dish name, category, and trilingual descriptions for donor verification (never claims food is safe from a photo).
  - **AI Smart Matching**: Safety-first weighted scoring (allergens & dietary restrictions enforced before scoring) with Gemini explanations in English, Tamil, or Sinhala.
  - **AI Waste Prediction**: Empirical day-of-week surplus forecasting paired with Gemini insights (requires >= 4 donor history records; never fabricates predictions).
  - **RePlate Voice Assistant**: Trilingual voice & text assistant with Gemini function calling (`searchNearbyFood`, `getFoodDetails`, `createDonationDraft`, `prepareFoodRequest`, `getDonationStatus`, `getRequestStatus`, `getDeliveryStatus`, `getNotifications`, `getImpactStatistics`, `changeLanguage`, `navigateToPage`), explicit confirmation before mutations, `gemini-3.8-flash-tts`, `gemini-3.5-transcribe`, and short-lived ephemeral tokens (`authTokens.create`) for `gemini-3.8-live`.
- **Transactional Allocation & Delivery Tracking**: Prevents concurrent overbooking via locked reservations, issues pickup/delivery OTP verification codes, and records confirmed sustainability impact without double-counting.
- **PWA & Offline Safety**: Installable web manifest and service worker (`public/sw.js`) that never serves stale food availability or fakes offline donations/requests.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, Lucide Icons, i18next, Recharts, Zod |
| Backend | Node.js, Express, TypeScript, Helmet, Express Rate Limit, Multer, `@google/genai` |
| Database & Cloud | Firebase Authentication, Cloud Firestore (`firestore.rules`, `firestore.indexes.json`), Cloud Storage (`storage.rules`), plus persistent local transactional store (`server/data/db.json`) |
| Location | Google Maps Platform (with Sri Lankan city coordinate & Haversine distance fallback) |
| Testing | Vitest, Supertest, React Testing Library, JSDOM |

---

## Project Structure

```text
RePlate/
├── public/                 # Original RePlate logo, PWA icons, manifest, service worker, food imagery
├── shared/                 # Shared TypeScript types, Sri Lankan cities, categories, Zod validation
├── src/
│   ├── components/         # Reusable UI design system, Layout, SplashScreen, VoiceAssistant, Map
│   ├── contexts/           # AppContext (auth, health/Gemini verification, notifications, accessibility)
│   ├── i18n/               # en.json, ta.json, si.json translation dictionaries
│   ├── lib/                # API client & Firebase web SDK wrapper
│   └── pages/              # Public, Auth/Onboarding, Donor, Receiver, Volunteer, Shared & Admin pages
├── server/
│   ├── db/                 # Transactional persistent store & Sri Lanka demonstration seed script
│   ├── routes/             # REST endpoints (auth, donations, workflows, ai, analytics, admin, notifications)
│   ├── services/           # Gemini AI integration, safety-first Smart Matching, statistical forecasting
│   ├── app.ts              # Express app factory
│   └── index.ts            # Server entry point
├── tests/                  # Integration & UI component test suites
├── docs/                   # Architecture, API reference, Competition guide, Known limitations
├── firestore.rules         # Cloud Firestore security rules
├── storage.rules           # Firebase Cloud Storage security rules
├── firestore.indexes.json  # Composite Firestore indexes
├── firebase.json           # Firebase Hosting & Emulator configuration
└── .env.example            # Placeholder environment template
```

---

## Getting Started

### 1. Prerequisites
- **Node.js** 24.12 or newer in the Node 24 release line
- **npm** >= 10

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` (never commit `.env` to git):
```bash
cp .env.example .env
```
Edit `.env` and set your **server-side** Google Gemini API key:
```env
GEMINI_API_KEY=your-actual-gemini-api-key
```
Optional integrations:
- **Firebase:** RePlate verifies Google ID tokens on the server and issues its own role-based session. Accounts, roles, donations, and deliveries remain in the transactional JSON store on Render.
- **Password recovery:** Set the Resend API key and verified sender in the server environment. See [deployment setup](DEPLOYMENT.md).
- **Google Maps:** Fill `VITE_GOOGLE_MAPS_API_KEY` (restricted by HTTP referrer in Google Cloud Console). Without it, RePlate uses the Sri Lankan city coordinate directory and Haversine distances.

> **Security Note:** Never prefix private credentials (`GEMINI_API_KEY`, `FIREBASE_PRIVATE_KEY`, `SESSION_SECRET`) with `VITE_`. All Gemini calls execute through backend endpoints under `/api/ai/*`, and Live API WebSocket sessions use short-lived ephemeral tokens (`POST /api/ai/voice/live-token`).

### 4. Seed Sri Lankan Demonstration Data
```bash
npm run seed
```
*(The server also auto-seeds on first startup when the local database is empty.)*

### 5. Run Locally (Development)
```bash
npm run dev
```
- **Frontend (Vite):** `http://localhost:5173`
- **Backend API (Express):** `http://localhost:4000`

### 6. Build & Run Production Bundle
```bash
npm run build
npm start
```
Serves both the REST API and built frontend on `http://localhost:4000`.

### 7. Verify TypeScript & Run Automated Tests
```bash
npm run lint
npm test
```

### 8. Verify Gemini Connectivity
With the server running:
```bash
curl http://localhost:4000/api/ai/status
curl -X POST http://localhost:4000/api/ai/verify
```
The UI displays `"Powered by Google AI"` and `"Gemini Connected & Verified"` only after a real API call succeeds (`geminiVerified: true`).

---

## Firebase Deployment & Emulators

```bash
npx firebase-tools@latest login
npx firebase-tools@latest emulators:start
```
To deploy Hosting, Firestore rules/indexes, and Storage rules:
```bash
npm run build
npx firebase-tools@latest deploy --only hosting,firestore:rules,firestore:indexes,storage
```

---

## Competition Demo Accounts

When demonstration mode is enabled (`demoModeEnabled: true`), quick sign-in cards appear on `/login` (default password: `RePlateDemo@2026`):

| Role | Name / Organization | Email | City |
|---|---|---|---|
| Donor | Ceylon Spice Kitchen (Demo) | `donor@replate-demo.org` | Colombo |
| Donor | Hillside Heritage Bakery (Demo) | `bakery.kandy@replate-demo.org` | Kandy |
| Donor | Northern Fresh Supermarket (Demo) | `market.jaffna@replate-demo.org` | Jaffna |
| Receiver | Colombo Community Care Kitchen (Demo) | `receiver@replate-demo.org` | Colombo |
| Receiver | Southern Elders Home (Demo) | `care.galle@replate-demo.org` | Galle |
| Receiver | Jaffna Hope Children Centre (Demo) | `hope.jaffna@replate-demo.org` | Jaffna |
| Volunteer | Dilshan Fernando | `volunteer@replate-demo.org` | Colombo |
| Administrator | RePlate Governance Team | `admin@replate-demo.org` | Colombo |

---

## Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [User & Competition Demonstration Guide](docs/USER_AND_COMPETITION_GUIDE.md)
- [Known Limitations & External Dependencies](docs/LIMITATIONS.md)
