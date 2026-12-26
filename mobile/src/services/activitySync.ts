import { Platform } from "react-native";
import { Pedometer } from "expo-sensors";
import * as TaskManager from "expo-task-manager";
import * as BackgroundTask from "expo-background-task";
import { api } from "../api/client";
import type { StepSource } from "../types/api";

export const STEP_SYNC_TASK_NAME = "HEALTH_WEALTH_STEP_SYNC";

export interface StepReadResult {
  steps: number;
  source: StepSource;
}

function getTodayStart(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Safely attempts to initialize and read today's steps from Health Connect (Android),
 * Apple HealthKit (iOS), or falls back gracefully to expo-sensors Pedometer.
 */
export async function readTodaySteps(requestPermissions = false): Promise<StepReadResult | null> {
  const start = getTodayStart();
  const end = new Date();

  if (Platform.OS === "android") {
    try {
      const hc = await import("react-native-health-connect");
      const initialized = await hc.initialize();
      if (initialized) {
        if (requestPermissions) {
          await hc.requestPermission([
            { accessType: "read", recordType: "Steps" },
          ]);
        }
        const granted = await hc.getGrantedPermissions();
        const hasSteps = granted.some(
          (p: { recordType?: string; accessType?: string }) =>
            p.recordType === "Steps" && p.accessType === "read",
        );
        if (hasSteps) {
          const agg = await hc.aggregateRecord({
            recordType: "Steps",
            timeRangeFilter: {
              operator: "between",
              startTime: start.toISOString(),
              endTime: end.toISOString(),
            },
          });
          const count = Math.max(0, Math.round(Number(agg.COUNT_TOTAL ?? 0)));
          return { steps: count, source: "health_connect" };
        }
      }
    } catch {
      // Health Connect unavailable (e.g., Expo Go or device without HC) -> fall back.
    }
  }

  if (Platform.OS === "ios") {
    try {
      const hk = await import("@kingstinct/react-native-healthkit");
      if (hk.isHealthDataAvailable?.()) {
        if (requestPermissions) {
          await hk.requestAuthorization({
            toRead: ["HKQuantityTypeIdentifierStepCount"],
          });
        }
        const stats = await hk.queryStatisticsForQuantity(
          "HKQuantityTypeIdentifierStepCount",
          ["cumulativeSum"],
          {
            filter: {
              date: {
                startDate: start,
                endDate: end,
              },
            },
          },
        );
        const count = Math.max(
          0,
          Math.round(Number(stats?.sumQuantity?.quantity ?? 0)),
        );
        return { steps: count, source: "healthkit" };
      }
    } catch {
      // HealthKit unavailable -> fall back.
    }
  }

  // Graceful fallback: expo-sensors Pedometer.
  if (Platform.OS !== "web") {
    try {
      const available = await Pedometer.isAvailableAsync();
      if (!available) return null;
      if (requestPermissions) {
        const perm = await Pedometer.requestPermissionsAsync();
        if (!perm.granted) return null;
      }
      const res = await Pedometer.getStepCountAsync(start, end);
      return { steps: Math.max(0, Math.round(res.steps)), source: "pedometer" };
    } catch {
      return null;
    }
  }

  return null;
}

export async function syncTodayStepsNow(requestPermissions = false) {
  const reading = await readTodaySteps(requestPermissions);
  if (!reading) return null;
  const res = await api.syncSteps(reading.steps, reading.source);
  return { ...res, source: reading.source };
}

// Register background task safely (only runs on custom dev/production native builds).
try {
  if (Platform.OS !== "web" && !TaskManager.isTaskDefined(STEP_SYNC_TASK_NAME)) {
    TaskManager.defineTask(STEP_SYNC_TASK_NAME, async () => {
      try {
        const reading = await readTodaySteps(false);
        if (!reading) return BackgroundTask.BackgroundTaskResult.Success;
        await api.syncSteps(reading.steps, reading.source);
        return BackgroundTask.BackgroundTaskResult.Success;
      } catch {
        return BackgroundTask.BackgroundTaskResult.Failed;
      }
    });
  }
} catch {
  // Ignore on unsupported runtimes.
}

export async function registerBackgroundStepSync(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(STEP_SYNC_TASK_NAME);
    if (!isRegistered) {
      await BackgroundTask.registerTaskAsync(STEP_SYNC_TASK_NAME, {
        minimumInterval: 15, // minutes
      });
    }
  } catch {
    // Non-fatal in Expo Go / simulators.
  }
}
