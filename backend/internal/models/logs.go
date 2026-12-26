package models

import "time"

// MealItem represents a single parsed or persisted food item within a meal.
type MealItem struct {
	Name              string `json:"name"`
	Quantity          string `json:"quantity"`
	EstimatedCalories int    `json:"estimated_calories"`
}

// MealDraft is the nullable meal object returned by AI parsing and submitted on confirm.
type MealDraft struct {
	MealType      string     `json:"meal_type"`
	Items         []MealItem `json:"items"`
	TotalCalories int        `json:"total_calories"`
	Confidence    float64    `json:"confidence"`
}

// ExpenseDraft represents a single parsed or confirmed expense item.
type ExpenseDraft struct {
	Title          string  `json:"title"`
	Amount         float64 `json:"amount"`
	Currency       string  `json:"currency"`
	ExpenseType    string  `json:"expense_type"`
	Category       string  `json:"category"`
	IsLinkedToMeal bool    `json:"is_linked_to_meal"`
	Confidence     float64 `json:"confidence"`
}

// WorkoutDraft represents a single parsed or confirmed workout entry.
type WorkoutDraft struct {
	WorkoutType    string  `json:"workout_type"`
	DurationMins   int     `json:"duration_mins"`
	CaloriesBurned int     `json:"calories_burned"`
	IsPostMealWalk bool    `json:"is_post_meal_walk"`
	Steps          int     `json:"steps"`
	Confidence     float64 `json:"confidence"`
}

// IncomeDraft represents a single parsed or confirmed income/savings inflow.
type IncomeDraft struct {
	Title      string  `json:"title"`
	Amount     float64 `json:"amount"`
	Currency   string  `json:"currency"`
	SourceType string  `json:"source_type"`
	Confidence float64 `json:"confidence"`
}

// ParsedLogDraft is the structured output returned by POST /api/logs/parse.
type ParsedLogDraft struct {
	Transcript string         `json:"transcript,omitempty"`
	Meal       *MealDraft     `json:"meal"`
	Expenses   []ExpenseDraft `json:"expenses"`
	Workouts   []WorkoutDraft `json:"workouts,omitempty"`
	Incomes    []IncomeDraft  `json:"incomes,omitempty"`
}

// ConfirmLogPayload is the JSON payload submitted in POST /api/logs/confirm.
type ConfirmLogPayload struct {
	InputMethod string         `json:"input_method"`
	LoggedAt    *time.Time     `json:"logged_at,omitempty"`
	Meal        *MealDraft     `json:"meal,omitempty"`
	Expenses    []ExpenseDraft `json:"expenses,omitempty"`
	Workouts    []WorkoutDraft `json:"workouts,omitempty"`
	Incomes     []IncomeDraft  `json:"incomes,omitempty"`
}

// MealLog is a persisted row from public.meal_logs with optional signed photo URL.
type MealLog struct {
	ID               string     `json:"id"`
	UserID           string     `json:"user_id"`
	LoggedAt         time.Time  `json:"logged_at"`
	MealType         string     `json:"meal_type"`
	Items            []MealItem `json:"items"`
	TotalCalories    int        `json:"total_calories"`
	PhotoStoragePath *string    `json:"photo_storage_path,omitempty"`
	PhotoURL         *string    `json:"photo_url,omitempty"`
	InputMethod      string     `json:"input_method"`
	LinkedExpenseID  *string    `json:"linked_expense_id,omitempty"`
	CreatedAt        time.Time  `json:"created_at"`
}

// ExpenseLog is a persisted row from public.expense_logs.
type ExpenseLog struct {
	ID          string    `json:"id"`
	UserID      string    `json:"user_id"`
	LoggedAt    time.Time `json:"logged_at"`
	Title       string    `json:"title"`
	Amount      float64   `json:"amount"`
	Currency    string    `json:"currency"`
	ExpenseType string    `json:"expense_type"`
	Category    string    `json:"category"`
	InputMethod string    `json:"input_method"`
	CreatedAt   time.Time `json:"created_at"`
}

// ConfirmLogResponse is returned by POST /api/logs/confirm.
type ConfirmLogResponse struct {
	Meal     *MealLog     `json:"meal,omitempty"`
	Expenses []ExpenseLog `json:"expenses"`
	Workouts []WorkoutLog `json:"workouts,omitempty"`
	Incomes  []IncomeLog  `json:"incomes,omitempty"`
}

// MealsListResponse is returned by GET /api/meals?date=YYYY-MM-DD.
type MealsListResponse struct {
	Date          string    `json:"date"`
	Meals         []MealLog `json:"meals"`
	TotalCalories int       `json:"total_calories"`
}

// ExpenseTotals summarizes daily spend by bucket.
type ExpenseTotals struct {
	Essential    float64 `json:"essential"`
	NotNecessary float64 `json:"not_necessary"`
	Investment   float64 `json:"investment"`
	Total        float64 `json:"total"`
}

// ExpensesListResponse is returned by GET /api/expenses?date=YYYY-MM-DD.
type ExpensesListResponse struct {
	Date     string        `json:"date"`
	Currency string        `json:"currency"`
	Expenses []ExpenseLog  `json:"expenses"`
	Totals   ExpenseTotals `json:"totals"`
}

// UpdateMealRequest is the JSON body for PATCH /api/meals/{id}.
type UpdateMealRequest struct {
	MealType      *string     `json:"meal_type,omitempty"`
	Items         *[]MealItem `json:"items,omitempty"`
	TotalCalories *int        `json:"total_calories,omitempty"`
}

// UpdateExpenseRequest is the JSON body for PATCH /api/expenses/{id}.
type UpdateExpenseRequest struct {
	Title       *string  `json:"title,omitempty"`
	Amount      *float64 `json:"amount,omitempty"`
	ExpenseType *string  `json:"expense_type,omitempty"`
	Category    *string  `json:"category,omitempty"`
}
