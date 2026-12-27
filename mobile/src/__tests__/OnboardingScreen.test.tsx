import React from "react";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockSubmitOnboarding = jest.fn<(payload: Record<string, unknown>) => Promise<void>>();
const mockSignOut = jest.fn<() => Promise<void>>();

jest.mock("lucide-react-native", () =>
  new Proxy({}, { get: () => () => null }),
);

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    submitOnboarding: mockSubmitOnboarding,
    signOut: mockSignOut,
  }),
}));

import { OnboardingScreen } from "../screens/OnboardingScreen";

describe("OnboardingScreen", () => {
  beforeEach(() => {
    mockSubmitOnboarding.mockReset();
    mockSignOut.mockReset();
  });

  it("requires display name before advancing past step 1", async () => {
    const { getByText } = await render(<OnboardingScreen />);
    await fireEvent.press(getByText("Next: Wealth"));

    expect(
      getByText("Please enter your name so we know what to call you."),
    ).toBeTruthy();
  });

  it("walks through Health -> Wealth -> Vibe breadcrumbs and submits payload", async () => {
    mockSubmitOnboarding.mockResolvedValue(undefined);
    const { getByText, getByPlaceholderText } = await render(<OnboardingScreen />);

    // Step 1: Health baseline
    expect(getByText("Tune your\nhealth baseline")).toBeTruthy();
    await fireEvent.changeText(getByPlaceholderText("Your first name"), "Jay");
    await fireEvent.press(getByText("Next: Wealth"));

    // Step 2: Wealth baseline
    expect(getByText("Set your\nmoney guardrails")).toBeTruthy();
    await fireEvent.press(getByText("Next: Vibe"));

    // Step 3: Vibe & schedule
    expect(getByText("Pick your vibe\n& daily rhythm")).toBeTruthy();
    await fireEvent.press(getByText("Playful Roast"));
    await fireEvent.press(getByText("Launch My Dashboard"));

    await waitFor(() => {
      expect(mockSubmitOnboarding).toHaveBeenCalledTimes(1);
    });
    const firstArg = mockSubmitOnboarding.mock.calls[0]?.[0];
    expect(firstArg?.display_name).toBe("Jay");
    expect(firstArg?.notification_tone).toBe("playful_roast");
  });
});
