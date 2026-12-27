import React from "react";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import { AuthScreen } from "../screens/AuthScreen";

const mockSignIn =
  jest.fn<(email: string, password: string) => Promise<void>>();
const mockSignUp =
  jest.fn<
    (email: string, password: string) => Promise<{ needsEmailConfirm: boolean }>
  >();

jest.mock(
  "lucide-react-native",
  () => new Proxy({}, { get: () => () => null }),
);

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    signIn: mockSignIn,
    signUp: mockSignUp,
    isConfigured: true,
  }),
}));

describe("AuthScreen", () => {
  beforeEach(() => {
    mockSignIn.mockReset();
    mockSignUp.mockReset();
  });

  it("validates empty credentials before calling signIn", async () => {
    const { getAllByText, getByText } = await render(<AuthScreen />);
    const signInButtons = getAllByText("Sign In");
    await fireEvent.press(signInButtons[signInButtons.length - 1]);

    expect(getByText("Enter both your email and password.")).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it("toggles to Sign Up mode and validates minimum password length", async () => {
    const { getByText, getByPlaceholderText } = await render(<AuthScreen />);
    await fireEvent.press(getByText("Sign Up"));

    await fireEvent.changeText(
      getByPlaceholderText("you@example.com"),
      "jay@example.com",
    );
    await fireEvent.changeText(
      getByPlaceholderText("Minimum 6 characters"),
      "123",
    );
    await fireEvent.press(getByText("Create Account"));

    expect(getByText("Password must be at least 6 characters.")).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("calls signIn with trimmed credentials when valid", async () => {
    mockSignIn.mockResolvedValue(undefined);
    const { getAllByText, getByPlaceholderText } = await render(<AuthScreen />);

    await fireEvent.changeText(
      getByPlaceholderText("you@example.com"),
      "jay@example.com",
    );
    await fireEvent.changeText(
      getByPlaceholderText("Minimum 6 characters"),
      "secret123",
    );
    const signInButtons = getAllByText("Sign In");
    await fireEvent.press(signInButtons[signInButtons.length - 1]);

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledWith("jay@example.com", "secret123");
    });
  });
});
