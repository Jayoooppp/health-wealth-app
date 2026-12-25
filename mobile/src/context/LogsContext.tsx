import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { api } from "../api/client";
import type {
  ExpenseLog,
  ExpenseTotals,
  HealthDashboardResponse,
  MealLog,
  UpdateExpensePayload,
  UpdateMealPayload,
  WealthDashboardResponse,
} from "../types/api";
import { useAuth } from "./AuthContext";

interface LogsContextValue {
  dateLabel: string;
  meals: MealLog[];
  totalCalories: number;
  expenses: ExpenseLog[];
  expenseTotals: ExpenseTotals;
  currency: string;
  healthDashboard: HealthDashboardResponse | null;
  wealthDashboard: WealthDashboardResponse | null;
  loadingLogs: boolean;
  logsError: string | null;
  refreshLogs: () => Promise<void>;
  editMeal: (id: string, payload: UpdateMealPayload) => Promise<void>;
  removeMeal: (id: string) => Promise<void>;
  editExpense: (id: string, payload: UpdateExpensePayload) => Promise<void>;
  removeExpense: (id: string) => Promise<void>;
}

const EMPTY_TOTALS: ExpenseTotals = {
  essential: 0,
  not_necessary: 0,
  investment: 0,
  total: 0,
};

const LogsContext = createContext<LogsContextValue | null>(null);

export function LogsProvider({ children }: { children: React.ReactNode }) {
  const { me } = useAuth();

  const [dateLabel, setDateLabel] = useState("");
  const [meals, setMeals] = useState<MealLog[]>([]);
  const [totalCalories, setTotalCalories] = useState(0);
  const [expenses, setExpenses] = useState<ExpenseLog[]>([]);
  const [expenseTotals, setExpenseTotals] = useState<ExpenseTotals>(EMPTY_TOTALS);
  const [currency, setCurrency] = useState("INR");
  const [healthDashboard, setHealthDashboard] =
    useState<HealthDashboardResponse | null>(null);
  const [wealthDashboard, setWealthDashboard] =
    useState<WealthDashboardResponse | null>(null);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);

  const refreshLogs = useCallback(async () => {
    if (!me?.onboarding_completed) return;
    setLoadingLogs(true);
    setLogsError(null);
    try {
      const [mealsRes, expensesRes, healthRes, wealthRes] = await Promise.all([
        api.getMeals(),
        api.getExpenses(),
        api.getHealthDashboard().catch(() => null),
        api.getWealthDashboard().catch(() => null),
      ]);
      setDateLabel(mealsRes.date || expensesRes.date);
      setMeals(mealsRes.meals);
      setTotalCalories(mealsRes.total_calories);
      setExpenses(expensesRes.expenses);
      setExpenseTotals(expensesRes.totals);
      setCurrency(
        expensesRes.currency || me.wealth_baseline?.currency || "INR",
      );
      if (healthRes) setHealthDashboard(healthRes);
      if (wealthRes) setWealthDashboard(wealthRes);
    } catch (err) {
      setLogsError(
        err instanceof Error ? err.message : "Could not load today's logs.",
      );
    } finally {
      setLoadingLogs(false);
    }
  }, [
    me?.onboarding_completed,
    me?.wealth_baseline?.currency,
    me?.user_profile.notification_tone,
    me?.health_baseline?.updated_at,
    me?.wealth_baseline?.updated_at,
  ]);

  useEffect(() => {
    if (me?.onboarding_completed) {
      void refreshLogs();
    } else {
      setMeals([]);
      setTotalCalories(0);
      setExpenses([]);
      setExpenseTotals(EMPTY_TOTALS);
      setHealthDashboard(null);
      setWealthDashboard(null);
    }
  }, [me?.onboarding_completed, refreshLogs]);

  const editMeal = useCallback(
    async (id: string, payload: UpdateMealPayload) => {
      await api.updateMeal(id, payload);
      await refreshLogs();
    },
    [refreshLogs],
  );

  const removeMeal = useCallback(
    async (id: string) => {
      await api.deleteMeal(id);
      await refreshLogs();
    },
    [refreshLogs],
  );

  const editExpense = useCallback(
    async (id: string, payload: UpdateExpensePayload) => {
      await api.updateExpense(id, payload);
      await refreshLogs();
    },
    [refreshLogs],
  );

  const removeExpense = useCallback(
    async (id: string) => {
      await api.deleteExpense(id);
      await refreshLogs();
    },
    [refreshLogs],
  );

  const value = useMemo<LogsContextValue>(
    () => ({
      dateLabel,
      meals,
      totalCalories,
      expenses,
      expenseTotals,
      currency,
      healthDashboard,
      wealthDashboard,
      loadingLogs,
      logsError,
      refreshLogs,
      editMeal,
      removeMeal,
      editExpense,
      removeExpense,
    }),
    [
      dateLabel,
      meals,
      totalCalories,
      expenses,
      expenseTotals,
      currency,
      healthDashboard,
      wealthDashboard,
      loadingLogs,
      logsError,
      refreshLogs,
      editMeal,
      removeMeal,
      editExpense,
      removeExpense,
    ],
  );

  return <LogsContext.Provider value={value}>{children}</LogsContext.Provider>;
}

export function useLogs(): LogsContextValue {
  const ctx = useContext(LogsContext);
  if (!ctx) {
    throw new Error("useLogs must be used inside LogsProvider");
  }
  return ctx;
}
