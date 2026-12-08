import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Sin "globals: true" Testing Library no limpia solo: se desmonta cada render al terminar la prueba
afterEach(() => cleanup());
