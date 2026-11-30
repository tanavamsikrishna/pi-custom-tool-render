/**
 * Built-in Args displays for bash and codemode.
 * Highlights `command` as bash or `code` as TypeScript, with other keys as YAML above.
 * A missing or non-string field, or a snapshot that cannot stay YAML, keeps the YAML Args display.
 * Does not draw inline results or the Result tab. Raw remains the args snapshot.
 */
import { wrapTextWithAnsi, type Component } from "@earendil-works/pi-tui";
import {
  colorDetailCode,
  colorDetailYaml,
  wrapDetailLine,
} from "./detail-content.js";
import {
  DETAIL_TRUNCATION,
  boundedText,
  field,
  type DetailRequest,
  type DetailTab,
} from "./detail-viewer-model.js";
import type {
  ArgsDisplay,
  DetailPageInput,
  ToolResultDisplay,
} from "./tool-result-display.js";
import { argsYamlDocument, yamlArgsDisplay } from "./yaml-args-display.js";

interface CodeArgsView {
  preface: string;
  code: string;
  truncated: boolean;
}

function snapshotRecord(rawText: string): Record<string, unknown> | undefined {
  try {
    const snapshot = JSON.parse(rawText) as unknown;
    if (snapshot === null || typeof snapshot !== "object" || Array.isArray(snapshot))
      return undefined;
    return snapshot as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

function codeArgsView(
  request: DetailRequest,
  key: string,
  fallback: DetailTab,
): CodeArgsView | undefined {
  if (typeof field(request.args, key) !== "string" || fallback.truncated)
    return undefined;
  const record = snapshotRecord(fallback.rawText);
  const code = record?.[key];
  if (!record || typeof code !== "string") return undefined;
  delete record[key];
  let preface = "";
  if (Object.keys(record).length > 0) {
    const yaml = argsYamlDocument(record);
    if (yaml === undefined) return undefined;
    preface = yaml;
  }
  const bounded = boundedText(code, false);
  return { preface, code: bounded.text, truncated: bounded.truncated };
}

function codeArgsTab(
  request: DetailRequest,
  key: string,
): { tab: DetailTab; view?: CodeArgsView } {
  const fallback = yamlArgsDisplay.render(request);
  const view = codeArgsView(request, key, fallback);
  if (!view) return { tab: fallback };
  return {
    view,
    tab: {
      id: "args",
      label: "Args",
      text: view.preface ? `${view.preface}\n\n${view.code}` : view.code,
      rawText: fallback.rawText,
      presentation: "text",
      masked: false,
      truncated: view.truncated,
    },
  };
}

function wrapBlock(text: string, width: number): string[] {
  const rows: string[] = [];
  for (const line of wrapTextWithAnsi(
    text.replace(/\t/g, "    "),
    Number.MAX_SAFE_INTEGER,
  )) {
    rows.push(...wrapDetailLine(line, width));
  }
  return rows;
}

function renderCodeArgsPage(
  view: CodeArgsView,
  language: string,
  theme: DetailPageInput["theme"],
): Component {
  const marker = `\n${DETAIL_TRUNCATION}`;
  const truncated = view.truncated && view.code.endsWith(marker);
  const source = truncated ? view.code.slice(0, -marker.length) : view.code;
  return {
    invalidate() {},
    render(width) {
      const limit = Math.max(1, Math.floor(width) || 1);
      const rows: string[] = [];
      if (view.preface) {
        rows.push(...wrapBlock(colorDetailYaml(view.preface, theme), limit));
        rows.push("");
      }
      if (source)
        rows.push(
          ...wrapBlock(
            colorDetailCode(source.replace(/\t/g, "    "), language),
            limit,
          ),
        );
      if (truncated) rows.push(...wrapBlock(DETAIL_TRUNCATION, limit));
      return rows;
    },
  };
}

function codeFieldArgs(key: string, language: string): ArgsDisplay {
  return {
    render(request) {
      return codeArgsTab(request, key).tab;
    },
    renderPage(input) {
      const view = codeArgsTab(input.request, key).view;
      return view ? renderCodeArgsPage(view, language, input.theme) : undefined;
    },
  };
}

export const bashArgsDisplay: ToolResultDisplay = {
  args: codeFieldArgs("command", "bash"),
};

export const codemodeArgsDisplay: ToolResultDisplay = {
  args: codeFieldArgs("code", "typescript"),
};
