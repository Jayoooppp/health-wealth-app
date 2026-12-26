import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { api } from "../api/client";
import type { HealthBaseline } from "../types/api";

const PUSH_TOKEN_KEY = "hw_registered_expo_push_token";
const WALK_TIMER_NOTIF_ID = "hw_active_walk_timer";
const WALK_DONE_NOTIF_ID = "hw_walk_complete_alert";
const MAX_WALK_TICK_IDS = 10;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function setupNotificationChannels(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Promise.all([
    Notifications.setNotificationChannelAsync("reminders", {
      name: "Daily Reminders",
      importance: Notifications.AndroidImportance.DEFAULT,
    }),
    Notifications.setNotificationChannelAsync("nudges", {
      name: "Ratio Nudges",
      importance: Notifications.AndroidImportance.HIGH,
    }),
    Notifications.setNotificationChannelAsync("eod_summary", {
      name: "Nightly Summary",
      importance: Notifications.AndroidImportance.DEFAULT,
    }),
    Notifications.setNotificationChannelAsync("walk_timer", {
      name: "Active Walk Timer",
      importance: Notifications.AndroidImportance.LOW,
      enableVibrate: false,
    }),
  ]);
}

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (Platform.OS === "web" || !Device.isDevice) return null;

  await setupNotificationChannels();

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== "granted") {
    const requested = await Notifications.requestPermissionsAsync();
    status = requested.status;
  }
  if (status !== "granted") return null;

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  if (!projectId) return null;

  try {
    const tokenRes = await Notifications.getExpoPushTokenAsync({ projectId });
    const token = tokenRes.data;
    if (token) {
      await api.registerPushToken(
        token,
        Platform.OS === "ios" ? "ios" : "android",
      );
      await SecureStore.setItemAsync(PUSH_TOKEN_KEY, token);
      return token;
    }
  } catch {
    // Non-fatal if FCM credentials are not attached yet.
  }
  return null;
}

export async function unregisterPushTokenOnSignOut(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const saved = await SecureStore.getItemAsync(PUSH_TOKEN_KEY);
    if (saved) {
      await api.deletePushToken(
        saved,
        Platform.OS === "ios" ? "ios" : "android",
      );
      await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY);
    }
  } catch {
    // Always allow sign out even if network call fails.
  }
}

export async function getNotificationPermissionStatus(): Promise<string> {
  if (Platform.OS === "web") return "unsupported";
  try {
    const perm = await Notifications.getPermissionsAsync();
    return perm.status;
  } catch {
    return "undetermined";
  }
}

function parseHHMM(raw: string | undefined, fallbackH: number, fallbackM: number) {
  if (!raw) return { hour: fallbackH, minute: fallbackM };
  const [hStr, mStr] = raw.split(":");
  const h = Number.parseInt(hStr, 10);
  const m = Number.parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return { hour: fallbackH, minute: fallbackM };
  }
  return { hour: h, minute: m };
}

/**
 * Cancels and reschedules fixed local daily notifications:
 * Breakfast, Lunch, Dinner, and 9:00 PM Evening Wallet Check-in.
 */
export async function rescheduleLocalReminders(hb: HealthBaseline | null): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== "granted") return;

    await setupNotificationChannels();
    await Notifications.cancelAllScheduledNotificationsAsync();

    const meals = [
      {
        title: "Breakfast check-in",
        body: "Start the day strong — snap or voice-log your breakfast.",
        time: parseHHMM(hb?.breakfast_time, 8, 30),
        data: { route: "food" },
      },
      {
        title: "Lunch check-in",
        body: "Log your lunch in seconds to unlock your 10-min walk combo.",
        time: parseHHMM(hb?.lunch_time, 13, 0),
        data: { route: "food" },
      },
      {
        title: "Dinner check-in",
        body: "Wrap up your meals for today so your projections stay sharp.",
        time: parseHHMM(hb?.dinner_time, 20, 0),
        data: { route: "food" },
      },
    ];

    for (const m of meals) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: m.title,
          body: m.body,
          sound: "default",
          data: m.data,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: m.time.hour,
          minute: m.time.minute,
          channelId: "reminders",
        },
      });
    }

    // Daily 9:00 PM wallet check-in
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Evening wallet check-in",
        body: "Any damage to the wallet today? Tap to log quickly.",
        sound: "default",
        data: { route: "wallet_checkin" },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 21,
        minute: 0,
        channelId: "reminders",
      },
    });
  } catch {
    // Non-fatal on simulators / unsupported runtimes.
  }
}

function formatNotifClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Displays/updates an ongoing silent notification in the shade so the user can
 * check their active 10-minute walk timer and steps without reopening the app.
 */
/**
 * Displays/updates the active walk notification in the shade.
 * On Android, uses @notifee/react-native's native OS chronometer
 * (showChronometer + chronometerDirection: 'down') so the countdown ticks
 * second-by-second natively even when the app is minimized or locked.
 * Falls back safely to expo-notifications on iOS or pre-rebuild clients.
 */
export async function updateWalkTimerNotification(params: {
  remainingSeconds: number;
  elapsedSeconds: number;
  steps: number;
  paused: boolean;
}): Promise<void> {
  if (Platform.OS === "web") return;

  if (Platform.OS === "android") {
    try {
      const notifeeModule = await import("@notifee/react-native");
      const notifee = notifeeModule.default;
      const { AndroidImportance } = notifeeModule;

      const channelId = await notifee.createChannel({
        id: "walk_timer_native",
        name: "Live Walk Timer",
        importance: AndroidImportance.LOW,
        vibration: false,
      });

      const isBonus = !params.paused && params.remainingSeconds <= 0;
      const targetTimestamp = params.paused
        ? Date.now()
        : isBonus
        ? Date.now() - Math.max(0, params.elapsedSeconds - 600) * 1000
        : Date.now() + Math.max(0, params.remainingSeconds) * 1000;

      const title = params.paused
        ? `Walk paused · ${formatNotifClock(params.remainingSeconds)} left`
        : isBonus
        ? "Post-meal walk · Bonus time"
        : "10-min post-meal walk";

      const body = `${params.steps.toLocaleString("en-US")} steps · Tap to open timer`;

      await notifee.displayNotification({
        id: WALK_TIMER_NOTIF_ID,
        title,
        body,
        data: { route: "workout", action: "start_post_meal_walk" },
        android: {
          channelId,
          ongoing: true,
          onlyAlertOnce: true,
          autoCancel: false,
          showTimestamp: !params.paused,
          showChronometer: !params.paused,
          chronometerDirection: isBonus ? "up" : "down",
          timestamp: targetTimestamp,
          pressAction: { id: "default" },
        },
      });
      return;
    } catch {
      // Fallback to expo-notifications if running on a pre-Notifee dev build.
    }
  }

  try {
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== "granted") return;

    const endAt = new Date(Date.now() + Math.max(0, params.remainingSeconds) * 1000);
    const endLabel = endAt.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    const title = params.paused
      ? `Walk paused · ${formatNotifClock(params.remainingSeconds)} left`
      : params.remainingSeconds > 0
      ? `10-min walk · Ends at ${endLabel}`
      : `Bonus walk time · +${formatNotifClock(params.elapsedSeconds - 600)}`;

    const body = `${params.steps.toLocaleString("en-US")} steps · Tap to return to live timer`;

    await Notifications.scheduleNotificationAsync({
      identifier: WALK_TIMER_NOTIF_ID,
      content: {
        title,
        body,
        sticky: true,
        autoDismiss: false,
        data: { route: "workout", action: "start_post_meal_walk" },
      },
      trigger:
        Platform.OS === "android"
          ? { channelId: "walk_timer" }
          : null,
    });
  } catch {
    // Non-fatal if notifications are unavailable.
  }
}

/**
 * Schedules a one-shot chime at 00:00 when the 10-minute post-meal walk finishes
 * while the app is minimized or the screen is off.
 */
export async function scheduleWalkCompleteAlert(secondsLeft: number): Promise<void> {
  if (Platform.OS === "web" || secondsLeft <= 0) return;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== "granted") return;

    await cancelWalkTickNotifications();
    await Notifications.cancelScheduledNotificationAsync(WALK_DONE_NOTIF_ID);

    await Notifications.scheduleNotificationAsync({
      identifier: WALK_DONE_NOTIF_ID,
      content: {
        title: "10 minutes complete!",
        body: "Tap to finish your post-meal walk and lock in your Combo Bonus.",
        data: { route: "workout", action: "start_post_meal_walk" },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(1, Math.ceil(secondsLeft)),
        channelId: "reminders",
      },
    });
  } catch {
    // Ignore on unsupported runtimes.
  }
}

async function cancelWalkTickNotifications(): Promise<void> {
  for (let m = 1; m <= MAX_WALK_TICK_IDS; m++) {
    const id = `hw_walk_tick_${m}`;
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
    await Notifications.dismissNotificationAsync(id).catch(() => undefined);
  }
}

export async function dismissWalkTimerNotifications(): Promise<void> {
  if (Platform.OS === "web") return;
  if (Platform.OS === "android") {
    try {
      const notifeeModule = await import("@notifee/react-native");
      await notifeeModule.default.cancelNotification(WALK_TIMER_NOTIF_ID);
    } catch {
      // Ignore if running on a pre-Notifee dev build.
    }
  }
  try {
    await cancelWalkTickNotifications();
    await Notifications.dismissNotificationAsync(WALK_TIMER_NOTIF_ID);
    await Notifications.cancelScheduledNotificationAsync(WALK_DONE_NOTIF_ID);
  } catch {
    // Ignore cleanup errors.
  }
}
