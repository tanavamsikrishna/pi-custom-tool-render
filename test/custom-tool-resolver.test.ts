/**
 * Every tool name is drawn here. next() is never called.
 * edit and write results are diffs. Every other result is empty.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { resolveToolRenderers } from "../src/custom-tool-resolver.ts";
import { registerToolArgumentPreview } from "../src/tool-argument-preview.ts";
import {
  DEFAULT_TOOL_DISPLAY_CONFIG,
  type ToolDisplayConfig,
} from "../src/types.ts";

const theme = {
  fg: (_color: string, text: string) => text,
  style: (text: string) => text,
};

function config(overrides: Partial<ToolDisplayConfig> = {}): ToolDisplayConfig {
  return { ...DEFAULT_TOOL_DISPLAY_CONFIG, ...overrides };
}

function rendered(
  component: { render(width: number): string[] } | undefined,
): string {
  return component?.render(120).join("\n") ?? "";
}

function callLine(
  toolName: string,
  args: unknown,
  context?: { cwd?: string; durationMs?: number; isPartial?: boolean },
): string {
  const resolved = resolveToolRenderers(toolName, () => config());
  return rendered(
    resolved.renderCall?.(
      args,
      theme as never,
      { executionStarted: false, ...context } as never,
    ) as { render(width: number): string[] },
  );
}

function resultLine(
  toolName: string,
  result: unknown,
  context?: unknown,
): string {
  const resolved = resolveToolRenderers(toolName, () => config());
  return rendered(
    resolved.renderResult?.(
      result,
      { expanded: false, isPartial: false },
      theme as never,
      context as never,
    ) as { render(width: number): string[] },
  );
}

test("no tool name falls through to next()", () => {
  for (const toolName of [
    "read",
    "bash",
    "edit",
    "write",
    "memory_search",
    "mcp__docs__search",
  ]) {
    const resolved = resolveToolRenderers(toolName, () => config());
    assert.equal(resolved.renderShell, "self", toolName);
    assert.equal(typeof resolved.renderCall, "function", toolName);
    assert.equal(typeof resolved.renderResult, "function", toolName);
  }
});

test("the call line is the tool name plus an argument preview", () => {
  const text = callLine("memory_search", { query: "docs" });
  assert.match(text, /^ .*memory_search \(query=docs\)/);
  assert.equal(text.includes("—"), false);
});

test("the call line never includes duration", () => {
  assert.match(
    callLine("memory_search", { query: "docs" }, { durationMs: 8 }).trimEnd(),
    /\(query=docs\)$/,
  );
  assert.doesNotMatch(
    callLine("memory_search", { query: "docs" }, { isPartial: true, durationMs: 8 }).trimEnd(),
    /ms/,
  );
});

test("a restored done row ticks, a pending row does not", () => {
  // Reload/resume rebuilds the row with a final result (isPartial: false)
  // but executionStarted stays false (callLine's default).
  assert.match(callLine("bash", { command: "ls" }, { isPartial: false }), /^\s*✓ bash \(ls\)/);
  assert.match(callLine("bash", { command: "ls" }, { isPartial: true }), /^\s*○ bash \(ls\)/);
});

test("the call line combines JSON argument and text result characters", () => {
  const resolved = resolveToolRenderers("memory_search", () => config());
  const args = { x: "y" };
  const context = { args, state: {}, durationMs: 5 };
  const call = resolved.renderCall?.(args, theme as never, context as never) as {
    render(width: number): string[];
  };
  resolved.renderResult?.(
    { content: [{ type: "text", text: "h".repeat(4991) }] } as never,
    { expanded: false, isPartial: false },
    theme as never,
    context as never,
  );
  assert.match(rendered(call).trimEnd(), /\(x=y\) · 5K chars$/);
  assert.doesNotMatch(rendered(call), /ms/);
});

test("built-in call lines use the tool preview", () => {
  const cwd = "/proj";
  assert.match(
    callLine("read", { path: "/proj/src/a.ts", offset: 2 }, { cwd }),
    /read \(\.\/src\/a\.ts 2-\)/,
  );
  assert.match(callLine("bash", { command: "ls -la", timeout: 5 }, { cwd }), /bash \(ls -la\)/);
  assert.equal(
    callLine("edit", { path: "/proj/src/a.ts", edits: [{ oldText: "secret", newText: "x" }] }, { cwd }).includes(
      "secret",
    ),
    false,
  );
  const search = callLine(
    "web_search",
    { query: "how does pi render tools", urls: ["https://example.com"] },
    { cwd },
  );
  assert.match(search, /web_search \(how does pi render tools\)/);
  assert.equal(search.includes("query="), false);
});

test("an empty call-line preview is shown empty", () => {
  const dispose = registerToolArgumentPreview("memory_search", {
    format: () => "",
  });
  try {
    const text = callLine("memory_search", { query: "docs" }).trimEnd();
    assert.match(text, /memory_search$/);
    assert.equal(text.includes("("), false);
    assert.equal(text.includes("query"), false);
  } finally {
    dispose();
  }
});

test("non-diff tools hide the result body", () => {
  for (const toolName of ["read", "bash", "codemode", "memory_search", "mcp"]) {
    const text = resultLine(toolName, {
      content: [{ type: "text", text: "Found 0 results" }],
      details: undefined,
    });
    assert.equal(text, "", toolName);
  }
});

test("edit renders the returned diff and write renders the written content", () => {
  const edit = resultLine(
    "edit",
    {
      content: [{ type: "text", text: "applied" }],
      details: {
        diff: "--- a/file.ts\n+++ b/file.ts\n@@ -1 +1 @@\n-old\n+new\n",
      },
    },
    { args: { path: "file.ts" } },
  );
  assert.match(edit, /new/);
  assert.equal(edit.includes("applied"), false);

  const write = resultLine(
    "write",
    {
      content: [{ type: "text", text: "wrote" }],
      details: undefined,
    },
    { args: { path: "file.ts", content: "hello\n" } },
  );
  assert.match(write, /hello/);
  assert.equal(write.includes("wrote"), false);
});

test("a failed edit shows the error instead of a diff", () => {
  const text = resultLine(
    "edit",
    {
      isError: true,
      content: [{ type: "text", text: "patch did not match" }],
      details: {
        diff: "--- a/file.ts\n+++ b/file.ts\n@@ -1 +1 @@\n-old\n+new\n",
      },
    },
    { args: { path: "file.ts" } },
  );
  assert.match(text, /patch did not match/);
  assert.equal(text.includes("+new"), false);
});
