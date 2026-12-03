/**
 * Tool call line and result gutter.
 * Status is a colored dot. Results sit under a box-drawing prefix.
 */
import type { Component } from "@earendil-works/pi-tui";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

export interface ToolCallStyleTheme {
  fg(color: string, text: string): string;
  bold(text: string): string;
}

export interface ToolCallStatusContext {
  executionStarted?: boolean;
  isError?: boolean;
  isPartial?: boolean;
  durationMs?: number;
  contextChars?: number;
}

function formatCharCount(count: number): string {
  if (count < 1000) return String(count);
  return `${(count / 1000).toFixed(1).replace(/\.0$/, "")}K`;
}

export function formatStatusMarker(
  theme: ToolCallStyleTheme,
  context?: ToolCallStatusContext,
): string {
  if (context?.isError) {
    return theme.fg("error", "●");
  }
  if (context?.isPartial) {
    return theme.fg("warning", "●");
  }
  return theme.fg("success", "●");
}

export function formatToolCall(
  toolName: string,
  target: string,
  theme: ToolCallStyleTheme,
  context?: ToolCallStatusContext,
): string {
  const marker = formatStatusMarker(theme, context);
  const label = toolName;
  const durationMs = context?.durationMs;
  const durationAvailable =
    typeof durationMs === "number" &&
    Number.isFinite(durationMs) &&
    durationMs >= 0;
  const duration = durationAvailable ? `${Math.round(durationMs)}ms` : undefined;
  const contextChars = context?.contextChars;
  const countAvailable =
    typeof contextChars === "number" &&
    Number.isFinite(contextChars) &&
    contextChars >= 0;
  const metrics =
    !context?.isPartial && duration && countAvailable
      ? ` ${theme.fg("muted", `(${formatCharCount(contextChars)} chars/${duration})`)}`
      : !context?.isPartial && duration
        ? ` ${theme.fg("muted", `(${duration})`)}`
        : "";
  return `${marker} ${theme.fg("toolTitle", theme.bold(label))} (${target})${metrics}`;
}

function isComponent(value: unknown): value is Component {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<Component>;
  return (
    typeof candidate.render === "function" &&
    typeof candidate.invalidate === "function"
  );
}

function stripLegacyResultMarker(line: string): string {
  const marker = "↳ ";
  const index = line.indexOf(marker);
  return index < 0
    ? line
    : `${line.slice(0, index)}${line.slice(index + marker.length)}`;
}

export interface ToolResultStyleOptions {
  connectRows?: boolean;
  theme?: Pick<ToolCallStyleTheme, "fg">;
}

export class ToolResultComponent implements Component {
  constructor(
    private readonly child: Component,
    private readonly options: ToolResultStyleOptions = {},
  ) {}

  render(width: number): string[] {
    if (width <= 0) {
      return [];
    }

    const firstPrefix = this.options.connectRows ? "  │ " : "  ⎿ ";
    const continuationPrefix = this.options.connectRows ? "  │ " : "    ";
    const lastPrefix = this.options.connectRows ? "  └ " : continuationPrefix;
    const prefixWidth = Math.max(
      visibleWidth(firstPrefix),
      visibleWidth(continuationPrefix),
      visibleWidth(lastPrefix),
    );
    const contentWidth = Math.max(1, width - prefixWidth);
    const childLines = this.child.render(contentWidth);
    const firstContentLine = childLines.findIndex(
      (line) => visibleWidth(line) > 0,
    );
    if (firstContentLine < 0) {
      return [];
    }

    const lastContentLine = childLines.length - 1;
    return childLines.map((rawLine, index) => {
      const plainPrefix =
        index === firstContentLine
          ? this.options.connectRows && firstContentLine === lastContentLine
            ? lastPrefix
            : firstPrefix
          : index === lastContentLine
            ? lastPrefix
            : continuationPrefix;
      const prefix =
        this.options.theme?.fg("muted", plainPrefix) ?? plainPrefix;
      const line =
        index === firstContentLine ? stripLegacyResultMarker(rawLine) : rawLine;
      return truncateToWidth(`${prefix}${line}`, width, "");
    });
  }

  invalidate(): void {
    this.child.invalidate();
  }
}

export function applyToolResultStyle(
  component: unknown,
  options: ToolResultStyleOptions = {},
): unknown {
  if (
    component instanceof ToolResultComponent ||
    !isComponent(component)
  ) {
    return component;
  }
  return new ToolResultComponent(component, options);
}
