<div align="center">

<img src="./mobile/assets/icon.png" alt="Health & Wealth Icon" width="76" height="76" />

# Health & Wealth

### _Stop getting scolded by spreadsheets. Start playing your habits._

[![React Native](https://img.shields.io/badge/React_Native-Expo-000020?style=for-the-badge&logo=expo&logoColor=white)](https://expo.dev/)
[![Go](https://img.shields.io/badge/Backend-Go-00ADD8?style=for-the-badge&logo=go&logoColor=white)](https://go.dev/)
[![Supabase](https://img.shields.io/badge/Database-Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Gemini AI](https://img.shields.io/badge/AI-Gemini_Multimodal-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Local Setup](https://img.shields.io/badge/Setup-Local-181717?style=for-the-badge&logo=visualstudiocode&logoColor=white)](#-getting-started)

**One app. Two pillars of life. Zero boring charts.**  
_Health & Wealth_ unifies daily **fitness & nutrition** with **personal finance** using multimodal AI logging and playful, forward-looking projections that turn everyday choices into a game.

[App Tour](#-app-tour) • [Features](#-key-features) • [Architecture](#-high-level-architecture) • [Tech Stack](#-tech-stack) • [Getting Started](#-getting-started) • [Roadmap](#-roadmap)

</div>

---

## 💡 The Idea

Most people juggle disconnected apps for budgeting, workouts, and calorie counting—even though health and wealth run on the exact same engine: **daily habits and consistency**. Worse, traditional trackers only show boring backward-looking stats (_"You ate 950 kcal"_ or _"You spent ₹450"_), which users quickly ignore.

**Health & Wealth flips the script:**

- **Playful "Future You" Projections:** Instead of dry numbers, get witty, exaggerated ripple-effect alerts—like _"At this pace, you'll go from 69 kg to 97 kg in 16 days"_ or _"Keep spending like this and your savings vanish in 3 months."_
- **Pick Your Vibe:** Choose between **Gentle Coach** (encouraging nudges) and **Playful Roast** (tongue-in-cheek accountability).
- **Single-Sentence Multi-Domain Logging:** Tap or hold the `+` button and type or say _"Had two masala dosas and filter coffee for 280 rupees"_, _"30 min gym"_, _"5000 Nifty SIP"_, or _"Salary 85000"_. Gemini Structured Outputs extract **meals, expenses, workouts, investments, and income** simultaneously (English & Hinglish).

---

## 📱 App Tour

> One cohesive **Paper & Lime** design language unifying health, fitness, and personal finance.

<table>
  <tr>
    <td width="38%" align="center">
      <img src="./docs/screenshots/health-dashboard.jpg" alt="Health Dashboard" width="230" />
    </td>
    <td width="62%">
      <sub><code>HEALTH · TODAY</code></sub>
      <h3>Health Dashboard & "Future You" Card</h3>
      <p>
        See your live calorie intake against your daily target with automatic <b>ember alerts</b> when you go over, paired with a cached <b>Gentle Coach</b> or <b>Playful Roast</b> projection and your 30-day weight trajectory.
      </p>
      <p>
        Includes a dedicated visual <b>Calories Burned</b> breakdown splitting resting <b>BMR</b>, <b>Steps</b>, and logged <b>Workouts</b>, plus your logging streak, next meal window, and recent meals.
      </p>
    </td>
  </tr>
  <tr>
    <td width="62%">
      <sub><code>WEALTH · TODAY</code></sub>
      <h3>Wealth Dashboard & Safe Spend Pace</h3>
      <p>
        Track today's spending against your deterministic <b>daily safe spend limit</b>, with your projected <b>savings runway</b> or <b>savings rate</b> front and center inside the mirrored "Future You" card.
      </p>
      <p>
        Toggle between <b>Today</b> and <b>This Month</b> in the 3-way <b>Spend Split</b> bar to compare <b>Essential</b>, <b>Not Necessary</b>, and <b>Investment</b> outflows at a glance.
      </p>
    </td>
    <td width="38%" align="center">
      <img src="./docs/screenshots/wealth-dashboard.jpg" alt="Wealth Dashboard" width="230" />
    </td>
  </tr>
  <tr>
    <td width="38%" align="center">
      <img src="./docs/screenshots/quick-log.jpg" alt="Quick-Log Sheet" width="230" />
    </td>
    <td width="62%">
      <sub><code>MULTIMODAL AI · (+)</code></sub>
      <h3>Quick-Log Anything in Seconds</h3>
      <p>
        Tap <b>+</b> for one-line <b>Smart AI</b> text input, auto-compressed camera/gallery <b>meal photos</b>, or quick manual entry — or <b>press and hold +</b> to speak naturally in English or Hinglish.
      </p>
      <p>
        Supports simultaneous extraction of <b>meals, expenses, workouts, investments/SIPs, and income</b> — always showing an editable confirmation card before anything saves.
      </p>
    </td>
  </tr>
  <tr>
    <td width="62%">
      <sub><code>HEALTH · LOG</code></sub>
      <h3>Meal Timeline & Calorie Progress</h3>
      <p>
        Review every meal chronologically with cached private S3 photo thumbnails, meal type pills, daily calorie progress, linked-expense badges, and one-tap edit or delete with instant summary reconciliation.
      </p>
    </td>
    <td width="38%" align="center">
      <img src="./docs/screenshots/meal-logs.jpg" alt="Meal Logs" width="230" />
    </td>
  </tr>
  <tr>
    <td width="38%" align="center">
      <img src="./docs/screenshots/expense-logs.jpg" alt="Expense Logs" width="230" />
    </td>
    <td width="62%">
      <sub><code>WEALTH · LOG</code></sub>
      <h3>Categorized Expense Ledger</h3>
      <p>
        Filter today's spending by <b>All</b>, <b>Essential</b>, <b>Not Necessary</b>, or <b>Investment</b>. Color-coded pills make impulse spending obvious against your daily safe limit.
      </p>
    </td>
  </tr>
  <tr>
    <td width="62%">
      <sub><code>HEALTH · ACTIVE</code></sub>
      <h3>Activity Tracker & 10-Min Walk Loop</h3>
      <p>
        Sync daily steps from <b>Health Connect</b>, <b>HealthKit</b>, or the phone pedometer fallback, log workouts with deterministic MET calorie estimates, and kick off a <b>10-minute post-meal walk</b> anytime (with a live Android chronometer and <b>Combo Bonus</b> when paired with a recent meal).
      </p>
    </td>
    <td width="38%" align="center">
      <img src="./docs/screenshots/activity-tracker.jpg" alt="Activity Tracker" width="230" />
    </td>
  </tr>
  <tr>
    <td width="38%" align="center">
      <img src="./docs/screenshots/income-investment-tracker.jpg" alt="Income and Investment Tracker" width="230" />
    </td>
    <td width="62%">
      <sub><code>WEALTH · GROWTH</code></sub>
      <h3>Income & Investment Tracker</h3>
      <p>
        The positive wealth counterpart to workouts: track <b>monthly savings target progress</b>, investment streaks, SIPs, and income inflows (<b>Salary</b>, <b>Freelance</b>, <b>Dividend</b>, <b>Savings</b>) in one clean view.
      </p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <br />
      <sub><code>HEALTH · PAST ANALYTICS</code></sub>
      <h3>Multi-Horizon Health Analytics & AI Insights</h3>
      <p>
        Slice your history across <b>Day</b>, <b>Week</b>, <b>Month</b>, <b>3M</b>, or a <b>Custom</b> calendar range with interactive chips for <b>meal type</b>, <b>activity</b> (workouts / post-meal walks), and <b>calorie status</b>. Pairs fast deterministic charts — <b>Calories Intake vs. Target</b>, <b>Steps Trend</b>, <b>Weight Pace</b>, and <b>Weekday vs. Weekend</b> comparisons — with a cached, filter-aware <b>AI Summary</b> card grounded strictly in your real numbers.
      </p>
      <p align="center">
        <img src="./docs/screenshots/health-analytics-1.jpg" alt="Health Analytics Filters and AI Summary" width="230" />
        &nbsp;&nbsp;
        <img src="./docs/screenshots/health-analytics-2.jpg" alt="Health Analytics KPIs and Calories Chart" width="230" />
        &nbsp;&nbsp;
        <img src="./docs/screenshots/health-analytics-3.jpg" alt="Health Analytics Steps and Weekday vs Weekend" width="230" />
      </p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <br />
      <sub><code>WEALTH · PAST ANALYTICS</code></sub>
      <h3>Multi-Horizon Wealth Analytics & Cash Outflow Mix</h3>
      <p>
        Filter spending history by <b>Essential</b>, <b>Not Necessary</b>, <b>Investment</b>, or category (<b>Food</b>, <b>Groceries</b>, <b>Travel</b>, etc.). Explore stacked <b>Cash Outflow Mix</b> bars against your daily safe limit, ranked <b>Categories</b> donut breakdowns, <b>Food-to-Wallet</b> overlap, and a cached <b>AI Summary</b> with expandable <b>Patterns & Action Plan</b> insights.
      </p>
      <p align="center">
        <img src="./docs/screenshots/wealth-analytics-1.jpg" alt="Wealth Analytics Filters and AI Summary" width="230" />
        &nbsp;&nbsp;
        <img src="./docs/screenshots/wealth-analytics-2.jpg" alt="Wealth Analytics KPIs and Cash Outflow Chart" width="230" />
        &nbsp;&nbsp;
        <img src="./docs/screenshots/wealth-analytics-3.jpg" alt="Wealth Analytics Category Breakdown" width="230" />
      </p>
    </td>
  </tr>
</table>

---

## ✨ Key Features (V1)

### 🧭 Mirrored 4-Tab Navigation

Switch seamlessly between **Health** and **Wealth** via a top segmented toggle, backed by a consistent 4-tab layout and a floating **`+`** quick-log button (_Tap for Photo/Text • Press & Hold for Voice_):

| Tab                              | 🏃 Health Mode                                                                                                                                                     | 💰 Wealth Mode                                                                                                                                                 |
| :------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Dashboard (Today)**         | Cached "Future You" card, calorie intake meter (ember alert when over target), visual **Calories Burned** split (**BMR / Steps / Workout**), streak & recent meals | Cached "Future You" card, daily spend meter (`spent` label + ember alert when over limit), 3-way **Spend Split** (**Today / Month**), streak & recent expenses |
| **2. Log (Food / Expenses)**     | Meal logging via **Photo, Voice, or Text** + editable confirmation card & signed photo thumbnails                                                                  | Manual, voice, or text expenses categorized as **Essential**, **Not Necessary**, or **Investment** with filter chips                                           |
| **3. Active (Workout / Growth)** | Step sync (**Health Connect / HealthKit / Pedometer**), 10-min post-meal walk timer with **Combo Bonus** & live Android chronometer, manual workouts               | Monthly savings target progress, **Investments / SIPs**, **Income / Savings** inflows, and investment streaks                                                  |
| **4. Past (Analytics)**          | Multi-horizon (**Day / Week / Month / 3M / Custom** calendar range) trends, filter chips, **Calories vs. Target**, **Steps**, **Weight Pace**, **Weekday vs. Weekend**, and cached filter-aware **AI Summary** | Multi-horizon trends, type/category filter chips, stacked **Cash Outflow Mix**, ranked **Categories** donut, **Food-to-Wallet** overlap, and cached filter-aware **AI Summary** |

### 🔔 Dynamic, Context-Aware Notifications

- **Local Daily Reminders:** Scheduled via `expo-notifications` for breakfast, lunch, dinner, and a 9:00 PM wallet check-in.
- **Post-Meal Walk Loop & Live Chronometer:** 12 minutes after a meal, a River worker sends a tone-matched nudge to walk for 10 minutes. During an active walk on Android, `@notifee/react-native` displays a silent native countdown chronometer (`09:59 → 09:58`) right in the notification shade.
- **Random-Time Ratio Checks:** River's hourly scheduler queues randomized Health (2/day) and Wealth (1/day) checks inside your waking hours, plus an immediate deduplicated Wealth alert when discretionary spend crosses your safe limit (capped at 4 non-EOD nudges/day).
- **End-of-Day Wrap-Up:** One nightly summary at your configured `eod_summary_time` combining Health and Wealth ratios.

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

| Layer                 | Technology                                                                                                                                                                                                       | Purpose                                                                                                                         |
| :-------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| **Mobile App**        | React Native, Expo SDK 58 (`expo-dev-client`), TypeScript (strict)                                                                                                                                               | Cross-platform iOS & Android app following the **Paper & Lime** design system in `style.md`                                     |
| **Native & Sensors**  | `expo-audio`, `expo-image`, `expo-image-manipulator`, `expo-sensors`, `expo-background-task`, `react-native-health-connect`, `@kingstinct/react-native-healthkit`, `expo-notifications`, `@notifee/react-native` | Compressed meal photos, in-memory voice recording, step sync with Pedometer fallback, local/push alerts & live walk chronometer |
| **Backend API**       | Go (Chi, `pgxpool`, River with `PollOnly: true`)                                                                                                                                                                 | High-performance REST API, deterministic projection engine, and Supavisor-safe PostgreSQL job queue                             |
| **Database & Auth**   | Supabase (PostgreSQL + Auth + RLS lockdown)                                                                                                                                                                      | Managed Postgres via Supavisor pooler, JWT (JWKS / HS256) verification, and pre-aggregated `daily_summaries`                    |
| **Object Storage**    | Supabase Storage S3 API (`aws-sdk-go-v2`)                                                                                                                                                                        | Private `meal-photos` bucket with 1-hour presigned URLs; raw audio clips are never persisted                                    |
| **AI Layer**          | Gemini API (`google.golang.org/genai`, default `gemini-2.5-flash`)                                                                                                                                               | Direct Structured Output parsing (text/photo/voice) and event-driven cached projection copy                                     |
| **Development Tools** | VS Code, Go, Node.js, Expo CLI, EAS Build                                                                                                                                                                        | Local development and custom dev-client APK/IPA builds                                                                          |

---

## 📂 Repository Structure

```text
health-wealth/
├── AGENTS.md                        # Architectural guardrails & coding conventions
├── style.md                         # Paper & Lime design system source of truth
├── README.md                        # Project overview, setup & roadmap
├── backend/                         # Go REST API, projection engine & River workers
│   ├── cmd/api/main.go              # Server entrypoint, Chi router & River startup
│   ├── migrations/
│   │   ├── 001_init.sql             # Core V1 schema + strict RLS lockdown
│   │   ├── 002_projection_cache.sql # JSONB projection metadata cache columns
│   │   ├── 003_phase4_activity_notifications.sql # Push tokens, income & notification logs
│   │   └── 004_phase5_analytics.sql # Analytics indexes & AI summary cache table
│   ├── internal/
│   │   ├── ai/                      # AIAnalyzer interface & GeminiAnalyzer
│   │   ├── analytics/               # Multi-horizon deterministic analytics & summary fallbacks
│   │   ├── config/                  # Environment config loader
│   │   ├── db/                      # pgxpool (Supavisor simple protocol)
│   │   ├── handlers/                # REST endpoints (profile, logs, meals, expenses, dashboards, activity, growth, devices)
│   │   ├── jobs/                    # River JobArgs, workers & daily scheduler
│   │   ├── middleware/              # Supabase JWT verifier (JWKS + HS256 fallback)
│   │   ├── models/                  # Shared request/response & DB structs
│   │   ├── notifications/           # PushSender interface, ExpoPushSender & copy templates
│   │   ├── projection/              # Pure deterministic Health & Wealth projection math
│   │   ├── service/                 # BMR/spend math, MET/step formulas, summary deltas & fallbacks
│   │   └── storage/                 # Private Supabase S3 PhotoStorage client
│   ├── .env.example
│   └── go.mod
└── mobile/                          # React Native (Expo SDK 58 + TypeScript) client
    ├── App.tsx                      # Font loader, Auth/Logs/Mode providers & root gate
    ├── app.json                     # Expo plugins, permissions & EAS config
    ├── eas.json                     # development / preview / production build profiles
    ├── .env.example
    └── src/
        ├── api/                     # Typed Go API client (+ base64/multipart media handling)
        ├── components/              # Shared Paper & Lime UI, QuickLog, ConfirmationModal, WalkTimerModal
        ├── context/                 # AuthContext, LogsContext, ModeContext
        ├── lib/                     # Supabase client (chunked SecureStore / web localStorage)
        ├── screens/                 # Auth, Onboarding, MainShell, Settings & mirrored tabs/
        ├── services/                # Step sync (Health Connect/HealthKit/Pedometer) & notifications
        ├── theme/                   # Design tokens synced with style.md
        └── types/                   # Shared strict TypeScript API types
```

---

## 🚀 Getting Started

### Prerequisites

- [VS Code](https://code.visualstudio.com/)
- [Go](https://go.dev/dl/) 1.x or newer
- [Node.js](https://nodejs.org/) 20 or newer
- [Expo CLI](https://docs.expo.dev/get-started/installation/)
- An Android or iOS phone on the **same Wi-Fi network** as your machine (with **Expo Go** for initial testing, or an **EAS Development Build** for native step tracking & push notifications)

### 1. Apply Supabase Migrations & Storage Setup

Run these idempotent SQL migrations in **Supabase Dashboard → SQL Editor**:

1. `backend/migrations/001_init.sql`
2. `backend/migrations/002_projection_cache.sql`
3. `backend/migrations/003_phase4_activity_notifications.sql`
4. `backend/migrations/004_phase5_analytics.sql`

Create a **private** Storage bucket named `meal-photos` and generate S3 credentials under **Storage → Settings → S3 Connection**.

### 2. Clone & Configure Environment

```bash
git clone https://github.com/Jayoooppp/health-wealth-app.git
cd health-wealth-app
```

Copy `backend/.env.example` → `backend/.env` and fill in your credentials:

- `PORT`, `DATABASE_URL` (Supavisor transaction pooler, port `6543`), `SUPABASE_URL`, optional `SUPABASE_JWT_SECRET`
- `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-2.5-flash`)
- `SUPABASE_S3_ENDPOINT`, `SUPABASE_S3_REGION`, `SUPABASE_S3_ACCESS_KEY_ID`, `SUPABASE_S3_SECRET_ACCESS_KEY`, `SUPABASE_STORAGE_BUCKET` (`meal-photos`)
- `APP_ENV` (`development` enables `POST /api/dev/notifications/trigger`), optional `EXPO_ACCESS_TOKEN`, optional `RIVER_MIGRATION_DATABASE_URL` (Session Pooler port `5432` if River DDL needs it)

Copy `mobile/.env.example` → `mobile/.env` using your laptop's local Wi-Fi IP:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.42:8090
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<your-supabase-anon-key>
```

### 3. Run the App

Use the repository `task.yml` commands with a Task-compatible runner:

- `task --taskfile task.yml install`
- `task --taskfile task.yml`
- `task --taskfile task.yml build`
- `task --taskfile task.yml test`
- `task --taskfile task.yml backend:run-air`
- `task --taskfile task.yml mobile:start-tunnel`

For **Phase 4 native features** (Health Connect / HealthKit, background step sync, push notifications, and the live Android walk chronometer), build and install the custom development client via EAS with your Firebase `google-services.json` credentials configured.

---

## 🗺️ Roadmap

- [x] **Architecture & V1 Spec:** Mirrored 4-tab design, Go + Expo + Supabase stack, local development setup
- [x] **Phase 1 — Foundation:** Supabase PostgreSQL schema, Auth (Google/Apple/Email), Onboarding flow
- [x] **Phase 2 — Multimodal Logging:** Photo, text, and voice dual-logging with Gemini Structured Outputs
- [x] **Phase 3 — Playful Engine:** Deterministic Health & Wealth projection math + Gentle/Roast copy generation
- [x] **Phase 4 — Active Loops:** 10-min post-meal walk tracker, HealthKit/Health Connect sync, random ratio checks & nightly summary
- [x] **Phase 5 — Past Analytics:** Multi-horizon (Day/Week/Month) charts backed by `daily_summaries`
- [ ] **V2 (Future):** Automated bank/SMS expense parsing, conversational AI Health & Wealth Coach, home screen widgets, wearable integrations

---
