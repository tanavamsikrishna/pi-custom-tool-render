/**
 * One registration covers the inline result, the overlay Result page, and the overlay Args page.
 * Dispose restores the defaults: empty inline body, generic Result tab, generic Args tab.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { Text } from "@earendil-works/pi-tui";
import { resolveToolRenderers } from "../src/custom-tool-resolver.ts";
import { DetailViewer } from "../src/detail-viewer.ts";
import { buildDetailModel } from "../src/detail-viewer-model.ts";
import { registerToolResultDisplay } from "../src/tool-result-display.ts";
import { DEFAULT_TOOL_DISPLAY_CONFIG } from "../src/types.ts";

const theme = {
  fg: (_color: string, text: string) => text,
  bold: (text: string) => text,
};

test("a result display owns both the inline body and the overlay Result page", () => {
  const dispose = registerToolResultDisplay("probe_render", {
    renderInline: () => new Text("inline-probe", 0, 0),
    detailDiff: () => ({
      display: {
        text: "diff-probe",
        masked: false,
        truncated: false,
        diff: { filePath: "probe.txt", source: "edit" },
      },
      raw: { text: "raw-probe", masked: false, truncated: false },
    }),
    renderDetail: () => ({
      render: () => ["popup-probe"],
    }),
  });
  try {
    const inline = resolveToolRenderers("probe_render", () => DEFAULT_TOOL_DISPLAY_CONFIG)
      .renderResult?.({ content: [{ type: "text", text: "hidden" }] }, { expanded: false, isPartial: false }, theme as never, {})
      ?.render(40)
      .join("\n");
    assert.match(inline ?? "", /inline-probe/);

    const model = buildDetailModel({
      kind: "tool",
      toolName: "probe_render",
      args: {},
      result: { content: [{ type: "text", text: "generic" }] },
    });
    assert.equal(model.tabs[0].text, "diff-probe");
    assert.equal(model.tabs[0].diff?.filePath, "probe.txt");

    const popup = new DetailViewer(model, {
      getHeight: () => 8,
      onClose: () => {},
      onRender: () => {},
    }).render(60).join("\n");
    assert.match(popup, /popup-probe/);
    assert.equal(popup.includes("diff-probe"), false);
  } finally {
    dispose();
  }
});

test("disposing a result display restores the empty inline body and generic overlay", () => {
  const dispose = registerToolResultDisplay("probe_render", {
    renderInline: () => new Text("inline-probe", 0, 0),
    renderDetail: () => ({ render: () => ["popup-probe"] }),
  });
  dispose();

  const inline = resolveToolRenderers("probe_render", () => DEFAULT_TOOL_DISPLAY_CONFIG)
    .renderResult?.({ content: [{ type: "text", text: "hidden" }] }, { expanded: false, isPartial: false }, theme as never, {})
    ?.render(40)
    .join("\n");
  assert.equal(inline, "");

  const model = buildDetailModel({
    kind: "tool",
    toolName: "probe_render",
    args: {},
    result: { content: [{ type: "text", text: "generic text" }] },
  });
  assert.equal(model.tabs[0].text, "generic text");
  assert.equal(model.tabs[0].diff, undefined);
  const popup = new DetailViewer(model, {
    getHeight: () => 8,
    onClose: () => {},
    onRender: () => {},
  }).render(60).join("\n");
  assert.match(popup, /generic text/);
  assert.equal(popup.includes("popup-probe"), false);
});

test("an Args display replaces the YAML implementation for that tool", () => {
  const request = {
    kind: "tool" as const,
    toolName: "probe_args",
    args: { command: "ls" },
    result: { content: [{ type: "text", text: "generic text" }] },
  };
  const dispose = registerToolResultDisplay("probe_args", {
    args: {
      render: () => ({
        id: "args",
        label: "Args",
        text: "args-probe",
        rawText: "args-raw",
        presentation: "text",
        masked: false,
        truncated: false,
      }),
      renderPage: () => ({ render: () => ["args-page"] }),
    },
  });
  try {
    const model = buildDetailModel(request);
    assert.equal(model.tabs[0].text, "generic text");
    assert.equal(model.tabs[1].id, "args");
    assert.equal(model.tabs[1].label, "Args");
    assert.equal(model.tabs[1].text, "args-probe");
    assert.equal(model.tabs[1].rawText, "args-raw");

    const viewer = new DetailViewer(model, {
      getHeight: () => 8,
      onClose: () => {},
      onRender: () => {},
    });
    viewer.handleInput("\t");
    const popup = viewer.render(60).join("\n");
    assert.match(popup, /args-page/);
    assert.equal(popup.includes("args-probe"), false);
    assert.equal(popup.includes("command:"), false);
  } finally {
    dispose();
  }

  const restored = buildDetailModel(request);
  assert.equal(restored.tabs[1].presentation, "yaml");
  assert.match(restored.tabs[1].text, /command:/);
  assert.equal(restored.tabs[0].text, "generic text");
});

test("bash and codemode Args displays are built-ins and dispose restores them", () => {
  const request = {
    kind: "tool" as const,
    toolName: "bash",
    args: { command: "echo hi", timeout: 1 },
    result: { content: [{ type: "text", text: "generic text" }] },
  };
  const before = buildDetailModel(request);
  assert.equal(before.tabs[0].text, "generic text");
  assert.equal(before.tabs[0].diff, undefined);
  assert.equal(before.tabs[1].presentation, "text");
  assert.equal(before.tabs[1].text, "timeout: 1\n\necho hi");

  const dispose = registerToolResultDisplay("bash", {});
  try {
    const hidden = buildDetailModel(request);
    assert.equal(hidden.tabs[1].presentation, "yaml");
    assert.match(hidden.tabs[1].text, /command:/);
    assert.equal(hidden.tabs[0].text, "generic text");
  } finally {
    dispose();
  }

  const restored = buildDetailModel(request);
  assert.equal(restored.tabs[1].presentation, "text");
  assert.equal(restored.tabs[1].text, "timeout: 1\n\necho hi");
  const inline = resolveToolRenderers("bash", () => DEFAULT_TOOL_DISPLAY_CONFIG)
    .renderResult?.({ content: [{ type: "text", text: "hidden" }] }, { expanded: false, isPartial: false }, theme as never, {})
    ?.render(40)
    .join("\n");
  assert.equal(inline, "");
  const codemode = buildDetailModel({
    ...request,
    toolName: "codemode",
    args: { code: "text(1)", label: "probe" },
  });
  assert.equal(codemode.tabs[0].text, "generic text");
  assert.equal(codemode.tabs[1].text, "label: probe\n\ntext(1)");
  assert.equal(
    buildDetailModel({ ...request, toolName: "read", args: { command: "echo hi" } }).tabs[1].presentation,
    "yaml",
  );
});

function questionnaireInline(
  result: unknown,
  options: { expanded?: boolean; isPartial?: boolean } = {},
  width = 60,
): string[] {
  const lines =
    resolveToolRenderers("questionnaire", () => DEFAULT_TOOL_DISPLAY_CONFIG)
      .renderResult?.(
        result,
        { expanded: false, isPartial: false, ...options },
        theme as never,
        {},
      )
      ?.render(width) ?? [];
  return lines.map((line) => line.trimEnd());
}

test("questionnaire answers show under the ⎿ gutter, note included", () => {
  const result = {
    content: [
      {
        type: "text",
        text: "Scope: user selected: 2. Full\nPriority: user wrote: ship it\n[Note]: user wrote: hi",
      },
    ],
    details: { cancelled: false },
  };
  assert.deepEqual(questionnaireInline(result), [
    "   ⎿ Scope: user selected: 2. Full",
    "     Priority: user wrote: ship it",
    "     [Note]: user wrote: hi",
  ]);
  // Always-all: expanding the row changes nothing.
  assert.deepEqual(questionnaireInline(result, { expanded: true }), questionnaireInline(result));
  // The overlay Result tab keeps the generic text.
  const model = buildDetailModel({
    kind: "tool",
    toolName: "questionnaire",
    args: {},
    result,
  });
  assert.match(model.tabs[0].text, /Scope: user selected: 2\. Full/);
});

test("questionnaire cancelled and error text show uniformly; empty stays hidden", () => {
  assert.deepEqual(
    questionnaireInline({
      content: [{ type: "text", text: "User cancelled the questionnaire" }],
      details: { cancelled: true },
    }),
    ["   ⎿ User cancelled the questionnaire"],
  );
  assert.deepEqual(
    questionnaireInline({
      content: [{ type: "text", text: "Error: No questions provided" }],
    }),
    ["   ⎿ Error: No questions provided"],
  );
  assert.equal(questionnaireInline({ content: [{ type: "text", text: "  \n " }] }).join(""), "");
  assert.equal(questionnaireInline({}).join(""), "");
  assert.equal(questionnaireInline({ content: [] }).join(""), "");
});

test("questionnaire inline strips ANSI/controls and wraps long answers to width", () => {
  const lines = questionnaireInline(
    {
      content: [
        {
          type: "text",
          text: `Long: user wrote: \u001b[31mred\u0007 ${"word ".repeat(30)}`,
        },
      ],
    },
    {},
    40,
  );
  const joined = lines.join("\n");
  assert.equal(joined.includes("\u001b"), false);
  assert.match(joined, /⎿ Long: user wrote: red word/);
  assert.ok(lines.length > 1);
  for (const line of lines) assert.ok(line.length <= 40, line);
});

test("disposing a questionnaire override restores the built-in inline body", () => {
  const result = { content: [{ type: "text", text: "Scope: user wrote: x" }] };
  const dispose = registerToolResultDisplay("questionnaire", {});
  try {
    assert.equal(questionnaireInline(result).join(""), "");
  } finally {
    dispose();
  }
  assert.deepEqual(questionnaireInline(result), ["   ⎿ Scope: user wrote: x"]);
});
