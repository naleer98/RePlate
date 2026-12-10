# RePlate User & Competition Demonstration Guide

## 1. Opening Experience
- Launch the app (`/`). Observe the **Animated Splash Screen** displaying the original RePlate logo, trilingual selector (`English | தமிழ் | සිංහල`), **Skip**, and **Get Started** buttons.
- Switch languages on the splash screen or header to verify full English, Tamil, and Sinhala UI translation.

## 2. Public Discovery & Impact
- Browse **Available Food Near You** on the homepage or open **Find Food** (`/find-food`) to filter by Sri Lankan city (`Colombo`, `Kandy`, `Galle`, `Jaffna`, etc.), category, dietary preference, and switch between Grid, List, and Map views.
- Visit **Our Impact** (`/impact`) to inspect real database-generated charts and export CSV impact reports.

## 3. End-to-End Rescue Demonstration (Competition Flow)
1. **Donor Flow**: Click **Login** -> select **Ceylon Spice Kitchen (Demo)** -> open **Donate Food & AI Scan** (`/donor/create`), upload a dish photo (uses live Gemini AI if `GEMINI_API_KEY` is configured), complete the safety declaration, and publish.
2. **Smart Matching**: In **Donor Dashboard**, click **AI Smart Match** on any active donation to view safety-filtered receiver rankings and explanations.
3. **Receiver Flow**: Sign in as **Colombo Community Care Kitchen (Demo)** -> search food -> submit a request -> switch back to Donor to **Approve** (transactionally reserving quantity and assigning a volunteer).
4. **Volunteer Flow**: Sign in as **Dilshan Fernando (Volunteer Demo)** -> track pickup/delivery codes -> advance delivery status to `Delivered`.
5. **Receipt & Impact**: As Receiver, click **Confirm Receipt** -> verify `/impact` totals increment without double-counting.
6. **Voice Assistant**: Click the bottom-right microphone button, switch between English, Tamil, and Sinhala, and test spoken/text commands such as `"Find food near me"` or `"Read sustainability impact statistics"`.
7. **Admin Portal**: Sign in as **RePlate Operations Admin (Demo)** (`/admin`) to verify pending volunteers, review safety reports, inspect AI activity logs, and check audit trails.
