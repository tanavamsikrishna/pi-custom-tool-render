/** Verifies shape-coded call-line markers, dim/error names, and alert-only char metrics. */
import assert from "node:assert/strict";
import test from "node:test";
import { formatToolCall } from "../src/tool-call-style.ts";

const theme = {
  fg: (color: string, text: string) => `[${color}]${text}[/]`,
  style: (text: string, options: { fg?: string; dim?: boolean }) =>
    `[${options.fg}${options.dim ? "+dim" : ""}]${text}[/]`,
};

test("marker is shape-coded: pending and partial ○, done ✓, error ✗", () => {
  assert.equal(
    formatToolCall("bash", "echo hello", theme),
    "[dim]○[/] [dim]bash[/] [dim]([/]echo hello[dim])[/]",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, { executionStarted: false }),
    "[dim]○[/] [dim]bash[/] [dim]([/]echo hello[dim])[/]",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      executionStarted: true,
      isPartial: true,
    }),
    "[dim]○[/] [dim]bash[/] [dim]([/]echo hello[dim])[/]",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, { executionStarted: true }),
    "[dim]✓[/] [dim]bash[/] [dim]([/]echo hello[dim])[/]",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      executionStarted: true,
      isError: true,
    }),
    "[error]✗[/] [error]bash[/] [dim]([/]echo hello[dim])[/]",
  );
});

test("a restored final row ticks even though execution never started", () => {
  // Pi rebuilds rows on reload/resume with updateResult() but no
  // markExecutionStarted(), so executionStarted stays false on done rows.
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      executionStarted: false,
      isPartial: false,
    }),
    "[dim]✓[/] [dim]bash[/] [dim]([/]echo hello[dim])[/]",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      executionStarted: false,
      isPartial: true,
    }),
    "[dim]○[/] [dim]bash[/] [dim]([/]echo hello[dim])[/]",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      executionStarted: false,
      isPartial: false,
      isError: true,
    }),
    "[error]✗[/] [error]bash[/] [dim]([/]echo hello[dim])[/]",
  );
});

test("omits empty parentheses", () => {
  assert.equal(
    formatToolCall("todo_upsert", "", theme),
    "[dim]○[/] [dim]todo_upsert[/]",
  );
  assert.equal(
    formatToolCall("todo_upsert", "", theme, { executionStarted: true }),
    "[dim]✓[/] [dim]todo_upsert[/]",
  );
});

test("shows character metrics only at or above 5000, middot-separated in dim red", () => {
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      executionStarted: true,
      contextChars: 4999,
    }),
    "[dim]✓[/] [dim]bash[/] [dim]([/]echo hello[dim])[/]",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      executionStarted: true,
      contextChars: 5000,
    }),
    "[dim]✓[/] [dim]bash[/] [dim]([/]echo hello[dim])[/] [error+dim]· 5K chars[/]",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      executionStarted: true,
      contextChars: 12000,
    }),
    "[dim]✓[/] [dim]bash[/] [dim]([/]echo hello[dim])[/] [error+dim]· 12K chars[/]",
  );
});

test("never shows duration, even when present in context", () => {
  const line = formatToolCall("bash", "echo hello", theme, {
    executionStarted: true,
    durationMs: 9999,
    contextChars: 12000,
  });
  assert.equal(line, "[dim]✓[/] [dim]bash[/] [dim]([/]echo hello[dim])[/] [error+dim]· 12K chars[/]");
  assert.equal(line.includes("ms"), false);
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      executionStarted: true,
      durationMs: 9999,
    }),
    "[dim]✓[/] [dim]bash[/] [dim]([/]echo hello[dim])[/]",
  );
});

test("omits unavailable, invalid, and partial metrics", () => {
  assert.equal(
    formatToolCall("bash", "echo hello", theme, { executionStarted: true }),
    "[dim]✓[/] [dim]bash[/] [dim]([/]echo hello[dim])[/]",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      executionStarted: true,
      contextChars: Number.NaN,
    }),
    "[dim]✓[/] [dim]bash[/] [dim]([/]echo hello[dim])[/]",
  );
  assert.equal(
    formatToolCall("bash", "echo hello", theme, {
      executionStarted: true,
      isPartial: true,
      contextChars: 12000,
      durationMs: 12,
    }),
    "[dim]○[/] [dim]bash[/] [dim]([/]echo hello[dim])[/]",
  );
});

test("metrics append after a bare name when there are no args", () => {
  assert.equal(
    formatToolCall("todo_upsert", "", theme, {
      executionStarted: true,
      contextChars: 5000,
    }),
    "[dim]✓[/] [dim]todo_upsert[/] [error+dim]· 5K chars[/]",
  );
});
