import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import Tool from "./Tool";

it("renders the tool page", () => {
  render(<Tool />);
  expect(
    screen.getByRole("heading", { name: "Cron Checker" }),
  ).toBeInTheDocument();
});
