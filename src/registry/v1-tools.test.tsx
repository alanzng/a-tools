import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { registry } from "./index";

it("still ships the seven v1 tools", () =>
  expect(registry.tools.map((t) => t.slug)).toEqual(
    expect.arrayContaining([
      "base64",
      "hash-generator",
      "json-formatter",
      "jwt-decoder",
      "unix-timestamp",
      "url-encode",
      "uuid-generator",
    ]),
  ));

it("every tool component loads and renders its own name as the heading", async () => {
  for (const tool of registry.tools) {
    const { default: Component } = await tool.component();
    const view = render(<Component />);
    expect(
      screen.getByRole("heading", { name: tool.name }),
    ).toBeInTheDocument();
    view.unmount();
  }
});
