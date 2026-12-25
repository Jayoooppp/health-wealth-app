export type NotificationTone = "gentle_coach" | "playful_roast";
export type Gender = "male" | "female" | "other";
export type ActivityLevel =
  | "sedentary"
  | "lightly_active"
  | "moderately_active"
  | "very_active";

export type AppMode = "health" | "wealth";
export type TabKey = "dashboard" | "log" | "active" | "past";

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
