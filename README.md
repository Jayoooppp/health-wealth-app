<div align="center">

# ⚡ Health & Wealth

### _Stop getting scolded by spreadsheets. Start playing your habits._

[![React Native](https://img.shields.io/badge/React_Native-Expo-000020?style=for-the-badge&logo=expo&logoColor=white)](https://expo.dev/)
[![Go](https://img.shields.io/badge/Backend-Go-00ADD8?style=for-the-badge&logo=go&logoColor=white)](https://go.dev/)
[![Supabase](https://img.shields.io/badge/Database-Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Gemini AI](https://img.shields.io/badge/AI-Gemini_Multimodal-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Local Setup](https://img.shields.io/badge/Setup-Local-181717?style=for-the-badge&logo=visualstudiocode&logoColor=white)](#-getting-started)

**One app. Two pillars of life. Zero boring charts.**  
_Health & Wealth_ unifies daily **fitness & nutrition** with **personal finance** using multimodal AI logging and playful, forward-looking projections that turn everyday choices into a game.

[Features](#-key-features) • [Architecture](#-high-level-architecture) • [Tech Stack](#-tech-stack) • [Getting Started](#-getting-started) • [Roadmap](#-roadmap)

</div>

---

## 💡 The Idea

Most people juggle disconnected apps for budgeting, workouts, and calorie counting—even though health and wealth run on the exact same engine: **daily habits and consistency**. Worse, traditional trackers only show boring backward-looking stats (_"You ate 950 kcal"_ or _"You spent ₹450"_), which users quickly ignore.

**Health & Wealth flips the script:**

- **Playful "Future You" Projections:** Instead of dry numbers, get witty, exaggerated ripple-effect alerts—like _"At this pace, you'll go from 69 kg to 97 kg in 16 days"_ or _"Keep spending like this and your savings vanish in 3 months."_
- **Pick Your Vibe:** Choose between **Gentle Coach** (encouraging nudges) and **Playful Roast** (tongue-in-cheek accountability).
- **Single-Sentence Dual Logging:** Hold the `+` button and say _"Had two masala dosas and filter coffee for 280 rupees."_ In seconds, AI logs your **calories** on the Health side and your **expense** on the Wealth side simultaneously.

---

## ✨ Key Features (V1)

### 🧭 Mirrored 4-Tab Navigation

Switch seamlessly between **Health** and **Wealth** via a top segmented toggle, backed by a consistent 4-tab layout and a floating **`+`** quick-log button (_Tap for Photo/Text • Press & Hold for Voice_):

| Tab                              | 🏃 Health Mode                                                                                         | 💰 Wealth Mode                                                                                             |
| :------------------------------- | :----------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| **1. Dashboard (Today)**         | Live calories eaten vs. burned (BMR + steps + workouts), intake-to-burn ratio, and playful status card | Today's spend vs. safe limit, split by **Essential / Not Necessary / Investment**, and savings runway card |
| **2. Log (Food / Expenses)**     | Meal logging via **Photo, Voice, or Text** + automated **10-min post-meal walk** loop                  | Manual, voice, or dual-logged expenses categorized as **Essential**, **Not Necessary**, or **Investment**  |
| **3. Active (Workout / Growth)** | Auto-synced step counter, 10-min post-meal walk tracker, and manual workout logging                    | Investments, SIPs, and savings additions (mirroring workouts as your positive wealth actions)              |
| **4. Past (Analytics)**          | Dynamic **Day / Week / Month** trends for calorie balance, step streaks, and weight trajectory         | Dynamic **Day / Week / Month** trends for spending ratios, savings rate, and investment consistency        |

### 🔔 Dynamic, Context-Aware Notifications

- **Post-Meal Walk Loop:** 10–15 minutes after a meal, get a nudge to take a quick 10-minute walk.
- **Random-Time Ratio Checks:** 2–3 randomized checks during your active hours evaluate your live calorie intake-to-burn ratio or discretionary spending pace and send dynamic, playful nudges.
- **End-of-Day Wrap-Up:** One nightly summary praising your wins or playfully warning you based on the day's combined Health & Wealth ratios.

---

## 🏗️ High-Level Architecture

```text
+--------------------------------------------------------------------------+
|                  MOBILE CLIENT (React Native + Expo)                     |
|   [Health | Wealth]   [Dashboard | Log | Active | Past]   [(+) Voice]    |
|   Native: Camera | Mic | Pedometer (HealthKit/Connect) | Push Receiver   |
+-------------------+----------------------------------+-------------------+
                    |                                  |
        1. Login    |                                  | 2. HTTPS + JWT
        (Get JWT)   |                                  |    (JSON / Media)
                    v                                  v
       +-------------------------+      +----------------------------------+
       |      SUPABASE AUTH      |      |       GO BACKEND API SERVER      |
       |  Google / Apple / Email |< - - |  (Cloud Run / Railway / Fly.io)  |
       +-------------------------+ JWT  |                                  |
                                 Verify |  * Router (Chi/Gin) + Auth MW    |
                                        |  * AI Orchestrator (Audio/Photo) |
                                        |  * Health & Wealth Projection    |
                                        |    Engine (Deterministic Math)   |
                                        |  * Job Worker (River)            |
                                        +----+------------+-----------+----+
                                             |            |           |
           +---------------------------------+            |           |
           | 3a. SQL (pgxpool                             | 3b. S3    | 4. External
           |     via Supavisor)                           |     API   |    APIs
           v                                              v           |
+----------------------------+            +---------------------+     |
|    SUPABASE POSTGRESQL     |            |  SUPABASE STORAGE   |     |
|  * Users & Meal Timings    |            |  * Compressed Meal  |     |
|  * Meals, Walks, Workouts  |            |    Photos only      |     |
|  * Expenses & Investments  |            |  (Audio discarded   |     |
|  * Daily Summaries & River |            |   after parsing)    |     |
+----------------------------+            +---------------------+     |
                                                                      |
               +-------------------------------------------+----------+
               |                                           |
               v                                           v
+----------------------------------+     +---------------------------------+
|      MULTIMODAL AI (Gemini)      |     |     PUSH (Expo Push / FCM)      |
|  * Meal Photo -> Calories JSON   |     |  * 10-min Walk Reminders        |
|  * Voice -> Meal + Expense JSON  |     |  * Random-Time Ratio Checks     |
|  * Playful "Future You" Roasts   |     |  * End-of-Day Summary           |
+----------------------------------+     +---------------------------------+
```

### 🧠 AI Design Philosophy

- **Direct Multimodal LLM Calls (Not Heavy Agents):** Single-step Structured Output calls keep logging fast (~1–2s) and reliable—even with bilingual/mixed-language voice notes.
- **Deterministic Math in Go:** All calorie deficits, BMR calculations, and savings runway projections are computed strictly in Go; the LLM only turns those verified facts into witty one-liners.

---

## 🛠️ Tech Stack

| Layer               | Technology                              | Purpose                                                                                                               |
| :------------------ | :-------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- |
| **Mobile App**      | React Native, Expo, TypeScript          | Cross-platform iOS & Android app with native camera, mic, notifications, and HealthKit / Health Connect step tracking |
| **Backend API**     | Go (`net/http` / Chi, `pgxpool`, River) | High-performance REST API, deterministic projection math, and PostgreSQL-backed job scheduling                        |
| **Database & Auth** | Supabase (PostgreSQL + Auth)            | Managed Postgres via Supavisor pooler, JWT authentication, and pre-aggregated `daily_summaries`                       |
| **Object Storage**  | Supabase Storage (S3 API)               | Stores compressed meal photos; raw audio clips are streamed to AI and discarded immediately                           |
| **AI Layer**        | Gemini API (`google.golang.org/genai`)  | Multimodal photo/voice-to-JSON extraction and playful copy generation                                                 |
| **Development Tools** | VS Code, Go, Node.js, Expo CLI       | Local development with no container setup required                                                                       |

---

## 📂 Repository Structure

```text
health-wealth-app/
├── backend/                   # Go API server, projection engine, River workers
│   ├── main.go
│   └── go.mod
├── mobile/                    # React Native (Expo + TypeScript) mobile app
│   ├── App.tsx
│   ├── .env                   # EXPO_PUBLIC_API_URL (gitignored)
│   └── package.json
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

- [VS Code](https://code.visualstudio.com/)
- [Go](https://go.dev/dl/) 1.x or newer
- [Node.js](https://nodejs.org/) 20 or newer
- [Expo CLI](https://docs.expo.dev/get-started/installation/)
- An Android or iOS phone on the **same Wi-Fi network** as your machine (with **Expo Go** for initial testing, or an **EAS Development Build** for native step tracking & push notifications)

### 1. Clone & Configure Environment

```bash
git clone https://github.com/Jayoooppp/health-wealth-app.git
cd health-wealth-app
```

Find your laptop's local Wi-Fi IP address (e.g., `192.168.1.42`) and create a local environment file:

**`mobile/.env`**

```env
EXPO_PUBLIC_API_URL=http://192.168.1.42:8080
```

### 2. Run the App

Open **two terminals**:

**Terminal 1 — Start the Go Backend**

```bash
cd backend
go run main.go
# Or use `air` for automatic live-reload on file save
```

**Terminal 2 — Start the Expo Dev Server**

```bash
cd mobile
npx expo start
```

Scan the QR code in Terminal 2 with your phone to launch the app and verify the connection to your Go backend. _(If your Wi-Fi blocks local connections, run `npx expo start --tunnel`.)_

---

## 🗺️ Roadmap

- [x] **Architecture & V1 Spec:** Mirrored 4-tab design, Go + Expo + Supabase stack, local development setup
- [ ] **Phase 1 — Foundation:** Supabase PostgreSQL schema, Auth (Google/Apple/Email), Onboarding flow
- [ ] **Phase 2 — Multimodal Logging:** Photo, text, and voice dual-logging with Gemini Structured Outputs
- [ ] **Phase 3 — Playful Engine:** Deterministic Health & Wealth projection math + Gentle/Roast copy generation
- [ ] **Phase 4 — Active Loops:** 10-min post-meal walk tracker, HealthKit/Health Connect sync, random ratio checks & nightly summary
- [ ] **Phase 5 — Past Analytics:** Multi-horizon (Day/Week/Month) charts backed by `daily_summaries`
- [ ] **V2 (Future):** Automated bank/SMS expense parsing, conversational AI Health & Wealth Coach, home screen widgets, wearable integrations

---
