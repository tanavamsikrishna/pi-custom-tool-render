/** Verifies call-row duration formatting and its omission when timing is unavailable. */
import assert from "node:assert/strict";
import test from "node:test";
import { formatToolCall } from "../src/tool-call-style.ts";

const theme = {
  fg: (_color: string, text: string) => text,
  bold: (text: string) => text,
};

test("formats a final tool duration at the end of the call line", () => {
  assert.equal(
    formatToolCall("bash", "echo hello", theme, { durationMs: 2.4 }),
    "● bash (echo hello) (2ms)",
  );
});

test("omits unavailable, invalid, and partial durations", () => {
  assert.equal(formatToolCall("bash", "echo hello", theme), "● bash (echo hello)");
  assert.equal(
    formatToolCall("bash", "echo hello", theme, { durationMs: Number.NaN }),
    "● bash (echo hello)",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      durationMs: 12,
      isPartial: true,
    }),
    "● bash (echo hello)",
  );
});

