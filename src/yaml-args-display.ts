/**
 * Built-in Args display.
 * Renders one YAML document of the sanitized args snapshot. rawText stays JSON.
 * Truncated or non-round-trippable snapshots stay JSON. Does not draw the overlay.
 * argsYamlDocument is that same encoding for an already sanitized snapshot.
 */
import { parse, stringify } from "yaml";
// Cycle: this module -> detail-viewer-model -> this module.
// Call those helpers only from render, not at module init.
import {
  DETAIL_LIMITS,
  boundedText,
  formatJsonReport,
  type DetailRequest,
  type DetailTab,
} from "./detail-viewer-model.js";
import type { ArgsDisplay } from "./tool-result-display.js";

const ARGS_YAML = {
  schema: "core",
  version: "1.2",
  aliasDuplicateObjects: false,
  directives: false,
  lineWidth: 0,
  minContentWidth: 0,
  blockQuote: "literal",
  trueStr: "true",
  falseStr: "false",
  nullStr: "null",
  doubleQuotedAsJSON: true,
} as const;

/** YAML for one already-parsed snapshot. Undefined means the caller must keep JSON. */
function encodeArgsYaml(value: unknown): string | undefined {
  try {
    const encoded = stringify(value, ARGS_YAML);
    if (
      typeof encoded !== "string" ||
      encoded.length === 0 ||
      encoded.startsWith("---") ||
      encoded.startsWith("%")
    )
      return undefined;
    const stripped = encoded.endsWith("\n") ? encoded.slice(0, -1) : encoded;
    if (stripped === encoded) return encoded;
    try {
      // Keep a trailing newline when it is block content, not a document terminator.
      if (
        JSON.stringify(parse(stripped, { schema: "core", version: "1.2" })) ===
        JSON.stringify(value)
      )
        return stripped;
    } catch {
      /* The terminator is content. */
    }
    return encoded;
  } catch {
    return undefined;
  }
}

/** Untruncated YAML for a sanitized snapshot. Undefined means the caller must keep JSON. */
export function argsYamlDocument(value: unknown): string | undefined {
  try {
    const yaml = encodeArgsYaml(value);
    if (yaml === undefined || boundedText(yaml, false).truncated) return undefined;
    return yaml;
  } catch {
    return undefined;
  }
}

function renderYamlArgs(request: DetailRequest): DetailTab {
  // JSON encodes a multiline command into one long string line. Keep the
  // relaxed line cap so that artifact can still be parsed and re-emitted
  // as one YAML document. Never walk tool-owned args a second time.
  const encoded = formatJsonReport(request.args);
  const bounded = boundedText(
    encoded.text,
    true,
    DETAIL_LIMITS.characters,
    DETAIL_LIMITS.lines,
    DETAIL_LIMITS.characters,
  );
  const report = {
    ...bounded,
    truncated: encoded.truncated || bounded.truncated,
  };
  const tab: DetailTab = {
    id: "args",
    label: "Args",
    ...report,
    rawText: report.text,
    presentation: "json",
  };
  if (report.truncated) return tab;
  try {
    const yaml = argsYamlDocument(JSON.parse(report.text));
    if (yaml === undefined) return tab;
    return { ...tab, text: yaml, presentation: "yaml", masked: false };
  } catch {
    return tab;
  }
}

export const yamlArgsDisplay: ArgsDisplay = {
  render: renderYamlArgs,
};
