import React from "react";
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render } from "@testing-library/react-native";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { SegmentedToggle } from "../components/SegmentedToggle";

describe("Core Paper & Lime UI components", () => {
  it("Button renders label, fires onPress, and ignores presses when disabled", async () => {
    const onPress = jest.fn();
    const { getByText, rerender } = await render(
      <Button label="Save Meal" onPress={onPress} />,
    );

    await fireEvent.press(getByText("Save Meal"));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(<Button label="Save Meal" onPress={onPress} disabled />);
    await fireEvent.press(getByText("Save Meal"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("Chip fires onPress handler", async () => {
    const onPress = jest.fn();
    const { getByText } = await render(
      <Chip label="Essential" active onPress={onPress} />,
    );
    await fireEvent.press(getByText("Essential"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("SegmentedToggle switches between Health and Wealth modes", async () => {
    const onChange = jest.fn();
    const { getByText } = await render(
      <SegmentedToggle mode="health" onChange={onChange} />,
    );

    await fireEvent.press(getByText("Wealth"));
    expect(onChange).toHaveBeenCalledWith("wealth");

    await fireEvent.press(getByText("Health"));
    expect(onChange).toHaveBeenCalledWith("health");
  });
});
