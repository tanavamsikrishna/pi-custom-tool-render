/**
 * Call-line interior for `todo_upsert`.
 *
 * Purpose: show the task title, and a status glyph only when the arguments include a known status.
 * Responsibilities: clean the title, color the glyph, and leave every other argument out.
 * Constraints: does not read the tool result or invent a status. An omitted, partial, or unknown
 * status draws no glyph. Failure is the row dot, not this text.
 */

import { sanitizePreviewArgs, truncatePreview } from "./arg-sanitize.js";
import {
  CUSTOM_ARGUMENT_PREVIEW_MAX_LENGTH,
  previewLimit,
} from "./arg-preview.js";

export interface TodoUpsertCallTheme {
  fg(color: string, text: string): string;
}

const STATUS_GLYPH = {
  pending: { symbol: "○", color: "muted" },
  in_progress: { symbol: "▶", color: "warning" },
  complete: { symbol: "✓", color: "success" },
  deleted: { symbol: "✕", color: "muted" },
} as const;

type TodoStatus = keyof typeof STATUS_GLYPH;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isTodoStatus(value: unknown): value is TodoStatus {
  return typeof value === "string" && Object.hasOwn(STATUS_GLYPH, value);
}

function includedStatus(args: Record<string, unknown>): TodoStatus | undefined {
  if (!Object.hasOwn(args, "status")) return undefined;
  return isTodoStatus(args.status) ? args.status : undefined;
}

function includedTitle(args: Record<string, unknown>): string | undefined {
  if (!Object.hasOwn(args, "title") || typeof args.title !== "string") return undefined;
  const title = sanitizePreviewArgs({ title: args.title }, ["title"]).title;
  return typeof title === "string" && title.length > 0 ? title : undefined;
}

/** Colored glyph and muted title. Empty when the arguments include neither. */
export function formatTodoUpsertTarget(
  args: unknown,
  theme: TodoUpsertCallTheme,
  maxLength = CUSTOM_ARGUMENT_PREVIEW_MAX_LENGTH,
): string {
  if (!isRecord(args)) return "";
  const limit = previewLimit(maxLength);
  const status = includedStatus(args);
  const glyph = status ? STATUS_GLYPH[status] : undefined;
  const rawTitle = includedTitle(args);
  const titleRoom = glyph ? limit - 2 : limit;
  const title =
    rawTitle && titleRoom >= 1 ? truncatePreview(rawTitle, titleRoom) : undefined;
  const parts: string[] = [];
  if (glyph) parts.push(theme.fg(glyph.color, glyph.symbol));
  if (title) parts.push(theme.fg("muted", title));
  return parts.join(" ");
}
