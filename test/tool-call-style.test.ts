/** Verifies call-row duration formatting and its omission when timing is unavailable. */
import assert from "node:assert/strict";
import test from "node:test";
import { formatToolCall } from "../src/tool-call-style.ts";

const theme = {
  fg: (_color: string, text: string) => text,
  bold: (text: string) => text,
};

test("formats combined character count and duration at the end of the call line", () => {
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      durationMs: 5.4,
      contextChars: 1200,
    }),
    "● bash (echo hello) (1.2K chars/5ms)",
  );
});

test("omits empty parentheses", () => {
  assert.equal(formatToolCall("todo_upsert", "", theme), "● todo_upsert");
  assert.equal(
    formatToolCall("todo_upsert", "", theme, { durationMs: 5 }),
    "● todo_upsert (5ms)",
  );
});

test("hides character counts under 500 and durations under 5ms", () => {
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      durationMs: 4.9,
      contextChars: 499,
    }),
    "● bash (echo hello)",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      durationMs: 4.6,
      contextChars: 500,
    }),
    "● bash (echo hello) (500 chars)",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      durationMs: 5,
      contextChars: 499,
    }),
    "● bash (echo hello) (5ms)",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      durationMs: 5,
      contextChars: 500,
    }),
    "● bash (echo hello) (500 chars/5ms)",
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

