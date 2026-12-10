# RePlate System Architecture

## Overview
RePlate uses a decoupled client-server architecture:
1. **Frontend (`src/`)**: React 19 + TypeScript + Vite + Tailwind CSS v4 + React Router v7 + i18next (`en`, `ta`, `si`) + Recharts.
2. **Backend (`server/`)**: Node.js + Express + TypeScript with Zod validation, Helmet security headers, rate limiting, `scrypt` password hashing, and signed RePlate sessions. Firebase Admin verifies Google ID tokens during login and registration.
3. **Shared Contracts (`shared/`)**: Single source of truth for domain types (`shared/types.ts`), Sri Lankan locations & food categories (`shared/constants.ts`), and Zod + food safety eligibility rules (`shared/validation.ts`).
4. **Database & Rules**: Cloud Firestore schema (`firestore.rules`, `firestore.indexes.json`, `storage.rules`) plus a mutex-locked persistent local store (`server/data/db.json`) for zero-dependency local execution.
5. **Google AI (`server/services/gemini.ts`)**: Uses `@google/genai` Interactions API (`gemini-4-hydrogen`, `gemini-3.8-flash-tts`, `gemini-3.5-transcribe`) strictly on the server so API keys never leak to browsers.

## Data Flow: End-to-End Food Rescue
1. Donor uploads photo -> `/api/ai/scan-food` returns structured suggestions + mandatory safety disclaimer.
2. Donor completes safety declaration -> `POST /api/donations` validates future deadlines (`safeUseDeadline >= collectionDeadline`) and publishes listing.
3. Receiver discovers food via `/find-food` (Grid / List / Map) or Voice Assistant -> `POST /api/requests`.
4. Donor approves -> `POST /api/requests/:id/approve` executes an atomic locked transaction decrementing `remainingQuantity` and optionally creating a `Delivery` with 4-digit OTP codes.
5. Volunteer updates delivery statuses (`accepted -> travelling_to_pickup -> collected -> in_transit -> delivered`).
6. Receiver confirms receipt -> `POST /api/requests/:id/confirm-receipt` atomically writes an `ImpactRecord` (idempotent by `requestId` to prevent double-counting).
