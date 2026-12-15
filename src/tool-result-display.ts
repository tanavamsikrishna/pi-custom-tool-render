/**
 * Per-tool drawing for the inline row and the click overlay.
 * One registration covers the inline body, the Result tab, and the Args display.
 * Built-ins: edit and write diffs; questionnaire answer text;
 * bash and codemode Args highlighting.
 * Unregistered names keep the defaults: empty inline body, generic Result tab, YAML Args.
 * Call-line previews are a separate registry.
 */
import type { ToolRenderResultOptions } from "@earendil-works/pi-coding-agent";
import type { Component } from "@earendil-works/pi-tui";
import type { DetailDiffTheme } from "./detail-diff.js";
import type { DetailRequest, DetailTab } from "./detail-viewer-model.js";
import type { ToolDisplayConfig } from "./types.js";
import {
  editResultDisplay,
  questionnaireResultDisplay,
  writeResultDisplay,
} from "./builtin-result-displays.js";
import {
  bashArgsDisplay,
  codemodeArgsDisplay,
} from "./code-args-display.js";

export interface InlineResultTheme {
  fg(color: string, text: string): string;
  bold(text: string): string;
}

export interface InlineResultContext {
  args?: unknown;
  isError?: boolean;
  isPartial?: boolean;
  executionStarted?: boolean;
}

export interface InlineResultInput {
  result: unknown;
  options: ToolRenderResultOptions;
  theme: InlineResultTheme;
  context?: InlineResultContext;
  config: ToolDisplayConfig;
}

export interface DetailTextReport {
  text: string;
  masked: boolean;
  truncated: boolean;
}

/** Popup Result snapshot that replaces the generic tab and joins Raw. */
export interface DetailDiffContribution {
  display: DetailTextReport & { diff: NonNullable<DetailTab["diff"]> };
  raw: DetailTextReport;
}

export interface DetailPageInput {
  request: DetailRequest;
  tab: DetailTab;
  theme?: DetailDiffTheme;
  config?: ToolDisplayConfig;
}

/** Popup Args tab. The built-in implementation renders YAML. */
export interface ArgsDisplay {
  render(request: DetailRequest): DetailTab;
  /**
   * Popup Args page. Omit to draw the tab with the built-in presentations.
   * Not used for Raw, Result, or Metadata.
   */
  renderPage?(input: DetailPageInput): Component | undefined;
}

export interface ToolResultDisplay {
  /** Inline result body. Omit or return undefined for an empty body. */
  renderInline?(input: InlineResultInput): Component | undefined;
  /**
   * Popup Result snapshot. Omit to keep the generic Result tab.
   * Called only when the tool call did not fail.
   * `source: "write"` forces the unified written-content pane.
   */
  detailDiff?(
    request: DetailRequest,
    status: string | undefined,
  ): DetailDiffContribution | undefined;
  /**
   * Popup Result page. Omit to draw the tab with the built-in presentations.
   * Not used for Raw, Args, or Metadata.
   */
  renderDetail?(input: DetailPageInput): Component | undefined;
  /** Popup Args display. Omit to use the YAML implementation. */
  args?: ArgsDisplay;
}

const builtins: Record<string, ToolResultDisplay> = {
  edit: editResultDisplay,
  write: writeResultDisplay,
  questionnaire: questionnaireResultDisplay,
  bash: bashArgsDisplay,
  codemode: codemodeArgsDisplay,
};
const overrides = new Map<string, ToolResultDisplay>();

/** Replaces that name, including a built-in, until dispose. */
export function registerToolResultDisplay(
  toolName: string,
  display: ToolResultDisplay,
): () => void {
  const previous = overrides.get(toolName);
  const hadPrevious = overrides.has(toolName);
  overrides.set(toolName, display);
  return () => {
    if (overrides.get(toolName) !== display) return;
    if (hadPrevious && previous) overrides.set(toolName, previous);
    else overrides.delete(toolName);
  };
}

export function toolResultDisplay(
  toolName: string,
): ToolResultDisplay | undefined {
  return overrides.get(toolName) ?? builtins[toolName];
}
