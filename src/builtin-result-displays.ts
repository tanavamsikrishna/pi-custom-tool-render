/**
 * Built-in result displays for edit and write, plus the questionnaire tool.
 * Inline rows are diffs for edit/write; questionnaire shows its answer text.
 * Overlay Result tabs are the same diffs.
 * Write shows supplied content, never an inferred overwrite delta.
 */
import { Text, type Component } from "@earendil-works/pi-tui";
import {
  renderEditDiffResult,
  renderWriteDiffResult,
} from "./diff-renderer.js";
// Cycle: this module -> detail-viewer-model -> tool-result-display -> this module.
// Call those helpers only from functions, not at module init.
import {
  DETAIL_LIMITS,
  DETAIL_TRUNCATION,
  boundedText,
  diffPath,
  field,
  sanitizeDetailText,
} from "./detail-viewer-model.js";
import { extractTextOutput } from "./render-utils.js";
import { applyToolResultStyle } from "./tool-call-style.js";
import { toRecord } from "./tool-metadata.js";
import type {
  DetailDiffContribution,
  InlineResultInput,
  InlineResultTheme,
  ToolResultDisplay,
} from "./tool-result-display.js";
import type { DetailRequest } from "./detail-viewer-model.js";

function textField(value: unknown, key: string): string | undefined {
  const raw = toRecord(value)[key];
  return typeof raw === "string" ? raw : undefined;
}

function toolPath(args: unknown): string | undefined {
  return textField(args, "file_path") ?? textField(args, "path");
}

function isToolError(input: InlineResultInput): boolean {
  return input.context?.isError === true || toRecord(input.result).isError === true;
}

function hiddenResult(): Text {
  return new Text("", 0, 0);
}

function errorResult(
  result: unknown,
  theme: InlineResultTheme,
  fallback: string,
): Component {
  const text =
    extractTextOutput(
      result as { content?: Array<{ type: string; text?: string }> },
    ).trim() || fallback;
  return applyToolResultStyle(new Text(theme.fg("error", text), 0, 0), {
    theme,
  }) as Component;
}

function editDetailDiff(
  request: DetailRequest,
): DetailDiffContribution | undefined {
  if (request.toolName !== "edit") return undefined;
  const payload = field(field(request.result, "details"), "diff");
  if (typeof payload !== "string") return undefined;
  if (
    !sanitizeDetailText(
      payload.slice(0, DETAIL_LIMITS.characters),
      false,
    ).trim()
  )
    return undefined;
  const report = boundedText(payload, false);
  return {
    display: {
      ...report,
      diff: { filePath: diffPath(request.args), source: "edit" },
    },
    raw: report,
  };
}

function writeDetailDiff(
  request: DetailRequest,
  status: string | undefined,
): DetailDiffContribution | undefined {
  if (
    request.toolName !== "write" ||
    request.result == null ||
    field(request.result, "isPartial") === true
  )
    return undefined;
  if (status !== undefined && !/^(?:success|completed|done)$/i.test(status))
    return undefined;
  const content = field(request.args, "content");
  if (typeof content !== "string") return undefined;

  // Supplied written content, never an inferred overwrite delta or a filesystem read.
  const raw = boundedText(content, false);
  const clean = sanitizeDetailText(
    content.slice(0, DETAIL_LIMITS.characters),
    false,
  );
  const lines = clean === "" ? [] : clean.split("\n", DETAIL_LIMITS.lines + 1);
  if (clean.endsWith("\n") && lines[lines.length - 1] === "") lines.pop();
  const header = "--- /dev/null\n+++ written-content";
  const noNewline = "\\ No newline at end of file";
  // Reserve headers, the newline diagnostic and the safety marker before accepting additions.
  let remaining =
    DETAIL_LIMITS.characters -
    `${header}\n@@ -0,0 +1,${DETAIL_LIMITS.lines} @@\n${noNewline}\n${DETAIL_TRUNCATION}`
      .length;
  let truncated = content.length > DETAIL_LIMITS.characters;
  const additions: string[] = [];
  for (const line of lines) {
    // Explicit canonical line numbers prevent source such as `123 text` or
    // `++i` from being guessed as diff metadata by the multi-format parser.
    const prefix = `+${additions.length + 1}|`;
    if (
      additions.length >= DETAIL_LIMITS.lines - 5 ||
      remaining < prefix.length + 1
    ) {
      truncated = true;
      break;
    }
    const kept = line.slice(
      0,
      Math.min(
        DETAIL_LIMITS.lineCharacters - prefix.length,
        remaining - prefix.length - 1,
      ),
    );
    if (kept.length < line.length) truncated = true;
    additions.push(prefix + kept);
    remaining -= prefix.length + kept.length + 1;
  }
  const text = [
    header,
    `@@ -0,0 +${additions.length ? `1,${additions.length}` : "0,0"} @@`,
    ...additions,
  ];
  if (!truncated && additions.length && !clean.endsWith("\n"))
    text.push(noNewline);
  if (truncated) text.push(DETAIL_TRUNCATION);
  return {
    display: {
      text: text.join("\n"),
      masked: false,
      truncated,
      diff: { filePath: diffPath(request.args), source: "write" },
    },
    raw,
  };
}

function renderEditInline(input: InlineResultInput): Component {
  if (isToolError(input)) {
    return errorResult(input.result, input.theme, "Edit failed.");
  }
  const args = input.context?.args;
  const partial =
    input.options.isPartial === true || input.context?.isPartial === true;
  const details = toRecord(input.result).details;
  const diff = textField(details, "diff");
  if (partial && !diff?.trim()) return hiddenResult();
  return renderEditDiffResult(
    details,
    { expanded: input.options.expanded, filePath: toolPath(args) },
    input.config,
    input.theme,
    "",
  );
}

function renderWriteInline(input: InlineResultInput): Component {
  if (isToolError(input)) {
    return errorResult(input.result, input.theme, "Write failed.");
  }
  const args = input.context?.args;
  const content = textField(args, "content");
  if (typeof content !== "string") return hiddenResult();
  return renderWriteDiffResult(
    content,
    {
      expanded: input.options.expanded,
      filePath: toolPath(args),
      fileExistedBeforeWrite: false,
    },
    input.config,
    input.theme,
    "",
  );
}

function renderQuestionnaireInline(input: InlineResultInput): Component {
  // Content text is canonical: answer lines, cancelled and error strings alike.
  // Answers are user-typed, so strip ANSI/controls before drawing them.
  const text = sanitizeDetailText(
    extractTextOutput(
      input.result as { content?: Array<{ type: string; text?: string }> },
    ),
    false,
  ).trim();
  if (!text) return hiddenResult();
  return applyToolResultStyle(
    new Text(input.theme.fg("toolOutput", text), 0, 0),
    { theme: input.theme },
  ) as Component;
}

export const questionnaireResultDisplay: ToolResultDisplay = {
  renderInline: renderQuestionnaireInline,
};

export const editResultDisplay: ToolResultDisplay = {
  renderInline: renderEditInline,
  detailDiff: (request) => editDetailDiff(request),
};

export const writeResultDisplay: ToolResultDisplay = {
  renderInline: renderWriteInline,
  detailDiff: writeDetailDiff,
};
