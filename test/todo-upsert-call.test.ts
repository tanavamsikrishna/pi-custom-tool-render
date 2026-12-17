/**
 * todo_upsert call line: title, and a status glyph only when the arguments include one.
 * No id, no field names, no inferred status, and no result gutter.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { resolveToolRenderers } from "../src/custom-tool-resolver.ts";
import { formatTodoUpsertTarget } from "../src/todo-upsert-call.ts";
import { DEFAULT_TOOL_DISPLAY_CONFIG } from "../src/types.ts";
import { CUSTOM_ARGUMENT_PREVIEW_MAX_LENGTH } from "../src/arg-preview.ts";

const plain = {
  fg: (_color: string, text: string) => text,
  style: (text: string) => text,
};

const painted = {
  fg: (color: string, text: string) => `[${color}]${text}[/]`,
  style: (text: string, options: { fg?: string; dim?: boolean }) =>
    `[${options.fg}${options.dim ? "+dim" : ""}]${text}[/]`,
};

function target(args: unknown, theme = plain): string {
  return formatTodoUpsertTarget(args, theme);
}

function callLine(
  args: unknown,
  context?: { isError?: boolean; isPartial?: boolean },
  theme = plain,
): string {
  const resolved = resolveToolRenderers("todo_upsert", () => DEFAULT_TOOL_DISPLAY_CONFIG);
  const component = resolved.renderCall?.(args, theme as never, {
    executionStarted: true,
    ...context,
  } as never) as { render(width: number): string[] } | undefined;
  return component?.render(160).join("\n") ?? "";
}

test("shows the title and a glyph only for a known status argument", () => {
  assert.equal(target({ title: "Write tests" }), "Write tests");
  assert.equal(target({ title: "Write tests", status: "pending" }), "○ Write tests");
  assert.equal(target({ title: "Write tests", status: "in_progress" }), "▶ Write tests");
  assert.equal(target({ title: "Write tests", status: "complete" }), "✓ Write tests");
  assert.equal(target({ title: "Write tests", status: "deleted" }), "✕ Write tests");
});

test("does not infer a status, and an unknown or partial status draws no glyph", () => {
  assert.equal(target({ title: "Write tests", id: 4 }), "Write tests");
  assert.equal(target({ title: "Write tests", status: "in_" }), "Write tests");
  assert.equal(target({ title: "Write tests", status: "done" }), "Write tests");
  assert.equal(target({ title: "Write tests", status: null }), "Write tests");
  assert.equal(target({ title: "Write tests" }).includes("○"), false);
});

test("leaves out id, priority, details, and field names", () => {
  const text = target({
    id: 3,
    title: "Write tests",
    status: "complete",
    priority: 9,
    details: "keep this off the row",
  });
  assert.equal(text, "✓ Write tests");
  assert.equal(text.includes("3"), false);
  assert.equal(text.includes("priority"), false);
  assert.equal(text.includes("details"), false);
  assert.equal(text.includes("status"), false);
  assert.equal(text.includes("title"), false);
});

test("a status-only call is the glyph, and an id-only call is empty", () => {
  assert.equal(target({ id: 1, status: "in_progress" }), "▶");
  assert.equal(target({ id: 1, priority: 2, details: "notes" }), "");
  assert.equal(target(null), "");
  assert.equal(target([]), "");
});

test("colors the glyph and dims the title", () => {
  assert.equal(
    target({ title: "Write tests", status: "in_progress" }, painted),
    "[warning]▶[/] [dim]Write tests[/]",
  );
  assert.equal(
    target({ title: "Write tests", status: "complete" }, painted),
    "[success]✓[/] [dim]Write tests[/]",
  );
  assert.equal(
    target({ title: "Write tests", status: "pending" }, painted),
    "[muted]○[/] [dim]Write tests[/]",
  );
  assert.equal(
    target({ title: "Write tests", status: "deleted" }, painted),
    "[muted]✕[/] [dim]Write tests[/]",
  );
  assert.equal(target({ title: "Write tests" }, painted), "[dim]Write tests[/]");
});

test("collapses the title onto one line and truncates it after the glyph", () => {
  assert.equal(target({ title: "Write\ntests", status: "pending" }), "○ Write tests");
  const title = "x".repeat(CUSTOM_ARGUMENT_PREVIEW_MAX_LENGTH);
  const shown = target({ title, status: "in_progress" });
  assert.equal(shown.startsWith("▶ "), true);
  assert.equal(shown.endsWith("…"), true);
  assert.equal(Array.from(shown).length, CUSTOM_ARGUMENT_PREVIEW_MAX_LENGTH);
  assert.equal(shown.includes("status"), false);
});

test("the call line uses that interior and the result stays empty", () => {
  const line = callLine({
    id: 2,
    title: "Write tests",
    status: "in_progress",
    priority: 1,
  });
  assert.match(line, /todo_upsert \(▶ Write tests\)/);
  assert.match(line, /^\s*✓ todo_upsert/);
  assert.equal(line.includes("id="), false);
  assert.equal(line.includes("status="), false);

  const failed = callLine(
    { title: "Write tests", status: "complete" },
    { isError: true },
    painted,
  );
  assert.match(
    failed,
    /\[error\]✗\[\/\] \[error\]todo_upsert\[\/\] \[dim\]\(\[\/\]\[success\]✓\[\/\] \[dim\]Write tests\[\/\]\[dim\]\)\[\/\]/,
  );

  const resolved = resolveToolRenderers("todo_upsert", () => DEFAULT_TOOL_DISPLAY_CONFIG);
  const result = resolved.renderResult?.(
    { content: [{ type: "text", text: "added\nid: 2\ntitle: Write tests\n" }] },
    { expanded: false, isPartial: false },
    plain as never,
    {},
  );
  assert.equal(result?.render(80).join("\n") ?? "", "");
});

test("an id-only call omits the parentheses", () => {
  const line = callLine({ id: 7 }).trimEnd();
  assert.match(line, /todo_upsert$/);
  assert.equal(line.includes("("), false);
  assert.equal(line.includes("7"), false);
});
