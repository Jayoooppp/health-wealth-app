# AGENTS.md — Health & Wealth Development Guide

This file provides instructions, architectural guardrails, and conventions for AI coding agents (including Antigravity) working on the **Health & Wealth** repository.

---

## 1. Project Overview

**Health & Wealth** is a mobile application that unifies daily **health & fitness** with **personal finance** using multimodal AI logging (photo, text, bilingual voice) and playful, forward-looking projections (_Gentle Coach_ vs. _Playful Roast_).

- **Navigation Model:** Top segmented toggle (`Health` | `Wealth`) paired with a mirrored 4-tab bottom bar:
  1. **Dashboard (Today):** Live intake vs. burn ratio (Health) / spend vs. safe limit (Wealth) + playful status card.
  2. **Log (Food / Expenses):** Meal logging + 10-min post-meal walk loop (Health) / categorized expenses: `Essential`, `Not Necessary`, `Investment` (Wealth).
  3. **Active (Workout / Growth):** Step counter, 10-min walk tracker, manual workouts (Health) / investments, SIPs, savings additions (Wealth).
  4. **Past (Analytics):** Dynamic Day / Week / Month trends powered by pre-aggregated `daily_summaries`.
- **Quick-Log Action:** Floating `+` button — **tap** for Photo/Text, **press-and-hold** for Voice (supports single-sentence dual meal+expense logging).

---

## 2. Styling & Design System (MANDATORY)

> **CRITICAL:** Always read and strictly adhere to **`./style.md`** in the root directory before creating or modifying any UI component, screen, theme token, typography, spacing, or color in `mobile/`.

- Never hardcode arbitrary hex colors, font sizes, or spacing values if they are defined in `style.md`.
- Maintain visual parity between the **Health** and **Wealth** tabs so both halves feel like one cohesive product.
- Keep animations smooth and playful using `react-native-reanimated`.

---

## 3. Repository Structure

```text
health-wealth-app/
├── AGENTS.md                  # Agent instructions (this file)
├── style.md                   # Source of truth for all UI/UX styling
├── README.md                  # Project overview & setup
├── backend/                   # Go REST API, projection engine, River workers
└── mobile/                    # React Native (Expo + TypeScript) client
```

---

## 4. Tech Stack

- **Mobile (`mobile/`):** React Native, Expo (TypeScript strict mode), `expo-secure-store`, `expo-notifications`, `expo-image`, `expo-camera`, `expo-audio`, `expo-background-task`, `react-native-reanimated`, `@kingstinct/react-native-healthkit` (iOS), `react-native-health-connect` (Android).
- **Backend (`backend/`):** Go (`net/http` or Chi), `pgxpool` (via Supabase Supavisor), `river` (PostgreSQL-backed job queue), `aws-sdk-go-v2` (Supabase Storage S3 API), `google.golang.org/genai` (Gemini API).
- **Database, Auth & Storage:** Supabase PostgreSQL, Supabase Auth (JWT), Supabase Storage.

---

## 5. Non-Negotiable Architectural Guardrails

### Backend & Database (Go + Supabase)

1. **Go Owns All Business Logic & DB Access:** The mobile app MUST NOT query Supabase PostgreSQL directly. Lock down Row-Level Security (RLS) on all tables with no public client policies.
2. **Auth Verification:** Mobile handles login via Supabase Auth and sends the JWT in `Authorization: Bearer <token>`. Go middleware must verify the JWT on every protected route.
3. **Deterministic Math Only:** **Never** use an LLM to calculate BMR, calorie deficits, weight projections, burn rates, or savings runways. All math must be deterministic Go code.
4. **Connection Pooling:** Always connect `pgxpool` through the Supabase **Supavisor** transaction pooler URL with modest pool limits (5–10 max connections per instance).
5. **Pre-Aggregated Analytics:** Keep the `daily_summaries` table updated on every meal, workout, step, expense, or investment write so the **Past** tab queries remain fast.
6. **Media Hygiene:** Compress meal photos on the mobile client (~150–300 KB) before uploading to Supabase Storage. **Never** persist raw voice audio clips—stream them from Go to Gemini and discard immediately after parsing.

### AI Layer (Gemini API)

1. **Direct Structured Outputs Only (No Agents in V1):** Use single-step multimodal LLM calls with strict JSON Schemas for photo/voice/text extraction. Do not introduce multi-step agent loops in V1.
2. **Interface Abstraction:** Wrap all LLM calls behind a clean Go interface (e.g., `AIAnalyzer`) so handlers never import or depend directly on the Gemini SDK.
3. **Cache Playful Copy:** Generate playful projection roasts/nudges only when a new log is confirmed, store the string in PostgreSQL, and serve it from the DB on subsequent dashboard loads.
4. **Bilingual Support:** Prompts and schemas must gracefully handle mixed-language input (e.g., Hinglish) and return a `confidence_score` so the mobile confirmation card can highlight uncertain fields.

### Mobile App (React Native + Expo)

1. **TypeScript Strict Mode:** Keep TypeScript strict; avoid `any`. Define shared API request/response types cleanly.
2. **Secure Storage:** Always store auth tokens in `expo-secure-store`, never in plain `AsyncStorage`.
3. **Confirmation Before Save:** Voice and photo logs must always show an editable confirmation card before committing to the backend.
4. **Notifications Split:**
   - Use local `expo-notifications` for fixed daily schedules (meal timings, 9 PM wallet check-in).
   - Use Go + River + Expo Push/FCM for dynamic triggers (10–15 min post-meal walk, random-time ratio checks, nightly summary).
5. **Graceful Sensor Fallback:** Always provide a simple 10-minute timer + phone pedometer fallback if HealthKit or Health Connect permissions are unavailable.

---

## 6. Development Commands

Use `task.yml` for every build, run, install, format, lint, type-check, or test command. Run Task-compatible commands with `task --taskfile task.yml <task-name>` (for example, `task --taskfile task.yml test`). Do not add ad-hoc tool commands to project documentation.

- Install dependencies: `task --taskfile task.yml install`
- Build the application: `task --taskfile task.yml build`
- Run both application halves: `task --taskfile task.yml`
- Run all validation: `task --taskfile task.yml test`
- Format and vet the backend: `task --taskfile task.yml backend:format-vet`
- Backend tasks: `backend:install`, `backend:build`, `backend:run`, `backend:run-air`, `backend:test`, `backend:format`, `backend:vet`
- Mobile tasks: `mobile:install`, `mobile:start`, `mobile:start-tunnel`, `mobile:start-android`, `mobile:start-ios`, `mobile:start-web`, `mobile:clean-start`, `mobile:typecheck`, `mobile:lint`, `mobile:doctor`, `mobile:build`

---

## 7. Agent Workflow Expectations

- **Before writing UI code:** Inspect `./style.md` and match its tokens, layout rules, and component patterns.
- **When adding an endpoint:** Update the Go handler, service/math logic, SQL queries, and corresponding TypeScript API client types in `mobile/` together so contracts stay in sync.
- **When modifying the DB schema:** Create an idempotent SQL migration and ensure `daily_summaries` stays consistent with any new fields.
- **Keep changes scoped:** Follow the phased V1 roadmap in `README.md` and avoid pulling V2 features (SMS/bank sync, conversational AI agents) into V1 unless explicitly requested.
