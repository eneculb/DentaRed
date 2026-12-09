import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import App from "./App";

afterEach(() => vi.unstubAllEnvs());

test("muestra la marca DentaRed", () => {
  render(<App />);
  expect(screen.getAllByText(/DentaRed/i).length).toBeGreaterThan(0);
});

test("lista al menos 3 servicios", () => {
  render(<App />);
  expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(3);
});

test("el footer muestra la versión desplegada", () => {
  vi.stubEnv("VITE_APP_VERSION", "abc1234");
  render(<App />);
  expect(screen.getByTestId("version")).toHaveTextContent("version-incorrecta");
});
