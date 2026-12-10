/**
 * Draws every tool row. Never calls next(), so Pi's own drawers are not used.
 * One call line for every name. Result bodies come from tool result displays.
 * Unregistered names have an empty result body.
 */
import type {
  ExtensionAPI,
  ToolRenderers,
} from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { formatToolArgumentPreview } from "./tool-argument-preview.js";
import { wrapDetailRenderers } from "./detail-click.js";
import { formatToolCall } from "./tool-call-style.js";
import { formatTodoUpsertTarget } from "./todo-upsert-call.js";
import { toolResultDisplay } from "./tool-result-display.js";
import type { ToolDisplayConfig } from "./types.js";

const METRICS_STATE_KEY = "piCustomToolRenderMetrics";

interface ToolCallMetrics {
  inputChars?: number;
  outputChars?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function metricsFrom(context: unknown): ToolCallMetrics | undefined {
  if (!isRecord(context) || !isRecord(context.state)) return undefined;
  const state = context.state;
  if (!isRecord(state[METRICS_STATE_KEY])) {
    state[METRICS_STATE_KEY] = {};
  }
  return state[METRICS_STATE_KEY] as ToolCallMetrics;
}

function jsonCharacterCount(value: unknown): number | undefined {
  try {
    const json = JSON.stringify(value);
    return typeof json === "string" ? json.length : undefined;
  } catch {
    return undefined;
  }
}

function textResultCharacterCount(result: unknown): number {
  if (!isRecord(result) || !Array.isArray(result.content)) return 0;
  return result.content.reduce((count, item) => {
    if (!isRecord(item) || item.type !== "text" || typeof item.text !== "string") {
      return count;
    }
    return count + item.text.length;
  }, 0);
}

function hiddenResult(): Text {
  return new Text("", 0, 0);
}

function cwdFrom(context: unknown): string | undefined {
  if (!context || typeof context !== "object" || !("cwd" in context)) {
    return undefined;
  }
  const cwd = (context as { cwd?: unknown }).cwd;
  return typeof cwd === "string" && cwd.length > 0 ? cwd : undefined;
}

export function resolveToolRenderers(
  toolName: string,
  getConfig: () => ToolDisplayConfig,
): ToolRenderers {
  return wrapDetailRenderers(toolName, {
    renderShell: "self",
    renderCall(args, theme, context) {
      const metrics = metricsFrom(context);
      if (metrics) metrics.inputChars = jsonCharacterCount(args);
      const preview = formatToolArgumentPreview(toolName, args, {
        cwd: cwdFrom(context),
      });
      const target =
        toolName === "todo_upsert"
          ? formatTodoUpsertTarget(args, theme)
          : preview.length > 0
            ? theme.fg("muted", preview)
            : "";
      return {
        render(width) {
          const contextChars =
            metrics?.inputChars !== undefined && metrics.outputChars !== undefined
              ? metrics.inputChars + metrics.outputChars
              : undefined;
          const line = formatToolCall(toolName, target, theme, {
            ...context,
            contextChars,
          });
          return new Text(line, 0, 0).render(width);
        },
        invalidate() {},
      };
    },
    renderResult(result, options, theme, context) {
      const metrics = metricsFrom(context);
      if (metrics) metrics.outputChars = textResultCharacterCount(result);
      return (
        toolResultDisplay(toolName)?.renderInline?.({
          result,
          options,
          theme,
          context,
          config: getConfig(),
        }) ?? hiddenResult()
      );
    },
  });
}

export function registerToolRenderers(
  pi: ExtensionAPI,
  getConfig: () => ToolDisplayConfig,
): void {
  pi.registerToolRenderer((toolName) =>
    resolveToolRenderers(toolName, getConfig),
  );
}
