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
import { toolResultDisplay } from "./tool-result-display.js";
import type { ToolDisplayConfig } from "./types.js";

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
      const line = formatToolCall(
        toolName,
        theme.fg(
          "muted",
          formatToolArgumentPreview(toolName, args, { cwd: cwdFrom(context) }),
        ),
        theme,
        context,
      );
      return new Text(line, 0, 0);
    },
    renderResult(result, options, theme, context) {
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
