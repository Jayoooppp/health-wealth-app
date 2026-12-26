export type NotificationTone = "gentle_coach" | "playful_roast";
export type Gender = "male" | "female" | "other";
export type ActivityLevel =
  | "sedentary"
  | "lightly_active"
  | "moderately_active"
  | "very_active";

export type AppMode = "health" | "wealth";
export type TabKey = "dashboard" | "log" | "active" | "past";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export type ExpenseType = "essential" | "not_necessary" | "investment";
export type ExpenseCategory =
  | "food"
  | "groceries"
  | "travel"
  | "bills"
  | "shopping"
  | "entertainment"
  | "health"
  | "investment"
  | "other";

export type ParseInputType = "text" | "photo" | "audio";

export interface UserProfile {
  id: string;
  display_name: string;
  onboarding_completed: boolean;
  notification_tone: NotificationTone;
  active_hours_start: string; // HH:MM
  active_hours_end: string; // HH:MM
  eod_summary_time: string; // HH:MM
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface HealthBaseline {
  user_id: string;
  weight_kg: number;
  height_cm: number;
  age: number;
  gender: Gender;
  target_weight_kg: number;
  activity_level: ActivityLevel;
  bmr_calories: number;
  daily_calorie_target: number;
  breakfast_time: string; // HH:MM
  lunch_time: string; // HH:MM
  dinner_time: string; // HH:MM
  updated_at: string;
}

export interface WealthBaseline {
  user_id: string;
  currency: string;
  monthly_income: number;
  monthly_fixed_essentials: number;
  monthly_savings_target: number;
  monthly_discretionary_limit: number;
  current_savings: number;
  daily_safe_spend_limit: number;
  updated_at: string;
}

export interface MeResponse {
  user_profile: UserProfile;
  health_baseline: HealthBaseline | null;
  wealth_baseline: WealthBaseline | null;
  onboarding_completed: boolean;
}

export interface OnboardingPayload {
  display_name: string;
  notification_tone: NotificationTone;
  active_hours_start: string;
  active_hours_end: string;
  eod_summary_time: string;
  timezone: string;

  weight_kg: number;
  height_cm: number;
  age: number;
  gender: Gender;
  target_weight_kg: number;
  activity_level: ActivityLevel;
  breakfast_time: string;
  lunch_time: string;
  dinner_time: string;

  currency: string;
  monthly_income: number;
  monthly_fixed_essentials: number;
  monthly_savings_target: number;
  monthly_discretionary_limit: number;
  current_savings: number;
}

export type UpdateSettingsPayload = Partial<OnboardingPayload>;

// -----------------------------------------------------------------------------
// Phase 2 — Logging, AI Drafts, Food & Expenses
// -----------------------------------------------------------------------------

export interface MealItem {
  name: string;
  quantity: string;
  estimated_calories: number;
}

export interface MealDraft {
  meal_type: MealType;
  items: MealItem[];
  total_calories: number;
  confidence: number;
}

export interface ExpenseDraft {
  title: string;
  amount: number;
  currency: string;
  expense_type: ExpenseType;
  category: ExpenseCategory;
  is_linked_to_meal: boolean;
  confidence: number;
}

export interface WorkoutDraft {
  workout_type: WorkoutType;
  duration_mins: number;
  calories_burned: number;
  is_post_meal_walk: boolean;
  steps: number;
  confidence: number;
}

export interface IncomeDraft {
  title: string;
  amount: number;
  currency: string;
  source_type: IncomeSourceType;
  confidence: number;
}

export interface ParsedLogDraft {
  transcript?: string;
  meal: MealDraft | null;
  expenses: ExpenseDraft[];
  workouts?: WorkoutDraft[];
  incomes?: IncomeDraft[];
}

export interface ConfirmLogPayload {
  input_method: string;
  logged_at?: string;
  meal?: MealDraft | null;
  expenses?: ExpenseDraft[];
  workouts?: WorkoutDraft[];
  incomes?: IncomeDraft[];
}

export interface MealLog {
  id: string;
  user_id: string;
  logged_at: string;
  meal_type: MealType;
  items: MealItem[];
  total_calories: number;
  photo_storage_path?: string | null;
  photo_url?: string | null;
  input_method: string;
  linked_expense_id?: string | null;
  created_at: string;
}

export interface ExpenseLog {
  id: string;
  user_id: string;
  logged_at: string;
  title: string;
  amount: number;
  currency: string;
  expense_type: ExpenseType;
  category: ExpenseCategory;
  input_method: string;
  created_at: string;
}

export interface ConfirmLogResponse {
  meal?: MealLog | null;
  expenses: ExpenseLog[];
  workouts?: WorkoutLog[];
  incomes?: IncomeLog[];
}

export interface MealsListResponse {
  date: string;
  meals: MealLog[];
  total_calories: number;
}

export interface ExpenseTotals {
  essential: number;
  not_necessary: number;
  investment: number;
  total: number;
}

export interface ExpensesListResponse {
  date: string;
  currency: string;
  expenses: ExpenseLog[];
  totals: ExpenseTotals;
}

export interface UpdateMealPayload {
  meal_type?: MealType;
  items?: MealItem[];
  total_calories?: number;
}

export interface UpdateExpensePayload {
  title?: string;
  amount?: number;
  expense_type?: ExpenseType;
  category?: ExpenseCategory;
}

// -----------------------------------------------------------------------------
// Phase 3 — Deterministic Projections & Live Mirrored Dashboards
// -----------------------------------------------------------------------------

export type ProjectionMood = "hype" | "chill" | "tease" | "alert";

export interface ProjectionCopy {
  headline: string;
  body: string;
  badge_label: string;
  mood: ProjectionMood;
  tone: NotificationTone;
}

export interface NextMealSlot {
  meal_type: MealType;
  label: string;
  time: string;
}

export interface SpendSplit {
  essential: number;
  not_necessary: number;
  investment: number;
  total: number;
  essential_pct: number;
  not_necessary_pct: number;
  investment_pct: number;
}

export interface HealthMetrics {
  calories_in: number;
  calories_burned_bmr: number;
  calories_burned_active: number;
  total_calories_burned: number;
  daily_calorie_target: number;
  remaining_calories: number;
  intake_to_burn_ratio: number;
  steps: number;
  weight_kg: number;
  target_weight_kg: number;
}

export interface HealthProjection {
  status: string;
  daily_delta_kcal: number;
  days_used_in_avg: number;
  projected_weight_30d_kg: number;
  days_to_target_weight?: number | null;
  playful_milestone_days: number;
  playful_milestone_weight_kg: number;
}

export interface HealthDashboardResponse {
  date: string;
  tone: NotificationTone;
  metrics: HealthMetrics;
  projection: HealthProjection;
  copy: ProjectionCopy;
  streak_days: number;
  next_meal_slot: NextMealSlot;
  recent_meals: MealLog[];
}

export interface WealthMetrics {
  today_essential: number;
  today_not_necessary: number;
  today_investment: number;
  today_total_spend: number;
  daily_safe_spend_limit: number;
  daily_remaining: number;
  daily_spend_ratio: number;
  mtd_essential: number;
  mtd_not_necessary: number;
  mtd_investment: number;
  mtd_total_spend: number;
  monthly_income: number;
  monthly_fixed_essentials: number;
  monthly_savings_target: number;
  current_savings: number;
  elapsed_days_in_month: number;
  days_in_month: number;
}

export interface WealthProjection {
  status: string;
  daily_burn_rate: number;
  projected_monthly_spend: number;
  projected_monthly_net: number;
  savings_runway_months?: number | null;
  savings_rate_pct?: number | null;
}

export interface WealthDashboardResponse {
  date: string;
  tone: NotificationTone;
  currency: string;
  metrics: WealthMetrics;
  split_today: SpendSplit;
  split_mtd: SpendSplit;
  projection: WealthProjection;
  copy: ProjectionCopy;
  streak_days: number;
  recent_expenses: ExpenseLog[];
}

// -----------------------------------------------------------------------------
// Phase 4 — Activity, Workouts, Wealth Growth & Push Notifications
// -----------------------------------------------------------------------------

export type StepSource = "health_connect" | "healthkit" | "pedometer";

export type WorkoutType =
  | "walk"
  | "run"
  | "strength"
  | "cycling"
  | "yoga"
  | "sports"
  | "other";

export type IncomeSourceType =
  | "salary"
  | "freelance"
  | "dividend"
  | "savings_transfer"
  | "other";

export type DevNotificationType =
  | "post_meal_walk"
  | "random_health_check"
  | "random_wealth_check"
  | "eod_summary";

export interface StepsSyncResponse {
  date: string;
  steps: number;
  step_calories: number;
  workout_calories: number;
  total_active_calories: number;
}

export interface WorkoutLog {
  id: string;
  user_id: string;
  logged_at: string;
  workout_type: WorkoutType;
  duration_mins: number;
  calories_burned: number;
  is_post_meal_walk: boolean;
  steps: number;
  created_at: string;
}

export interface CreateWorkoutPayload {
  workout_type: WorkoutType;
  duration_mins: number;
  calories_burned?: number;
  is_post_meal_walk?: boolean;
  steps?: number;
  logged_at?: string;
}

export interface CreateWorkoutResponse {
  workout: WorkoutLog;
  combo_unlocked: boolean;
  post_meal_walk_combo_count: number;
  total_active_calories: number;
}

export interface WorkoutsListResponse {
  date: string;
  workouts: WorkoutLog[];
  steps: number;
  step_calories: number;
  workout_calories: number;
  total_active_calories: number;
  post_meal_walk_combo_count: number;
}

export interface IncomeLog {
  id: string;
  user_id: string;
  logged_at: string;
  title: string;
  amount: number;
  currency: string;
  source_type: IncomeSourceType;
  created_at: string;
}

export interface WealthGrowthResponse {
  month: string;
  currency: string;
  monthly_savings_target: number;
  mtd_invested: number;
  mtd_income: number;
  target_progress_pct: number;
  investment_streak_days: number;
  investments: ExpenseLog[];
  incomes: IncomeLog[];
}
