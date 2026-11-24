/**
 * User messages are a blue rule on the edit tool's inline wash, with one margin line.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  backgroundAnsi,
  mixColors,
  rgbColor,
  visibleWidth,
} from "@earendil-works/pi-tui";
import {
  patchNativeUserMessagePrototype,
  type PatchableUserMessagePrototype,
} from "../src/user-message-box-renderer.ts";

const BORDER_FG = "\x1b[34m";
const RESET_FG = "\x1b[39m";
const RESET_BG = "\x1b[49m";
const borderColor = rgbColor(95, 168, 204);
const wash = backgroundAnsi(
  mixColors(rgbColor(0, 0, 0), borderColor, 0.26, "srgb"),
  "truecolor",
);

function theme() {
  return {
    fg(color: string, text: string) {
      return color === "border" ? `${BORDER_FG}${text}${RESET_FG}` : text;
    },
    colors: { border: borderColor },
    appearance: "dark" as const,
    getColorMode: () => "truecolor" as const,
  };
}

function tinted(text: string, width: number): string {
  const line = text ? `${BORDER_FG}▌${RESET_FG} ${text}` : `${BORDER_FG}▌${RESET_FG}`;
  const gap = width - visibleWidth(line);
  return `${wash}${line}${" ".repeat(Math.max(0, gap))}${RESET_BG}`;
}

function patch(
  lines: string[],
  enabled = true,
): PatchableUserMessagePrototype & { render(width: number): string[] } {
  const prototype = {
    render(_width: number) {
      return lines;
    },
  };
  patchNativeUserMessagePrototype(
    prototype,
    () => theme(),
    () => enabled,
  );
  return prototype;
}

test("a user message is a blue rule on an inline wash, with one margin line", () => {
  const width = 40;
  const prototype = patch(["How about the styling", "", "second line", ""]);
  const pad = tinted("", width);
  assert.deepEqual(prototype.render(width), [
    pad,
    tinted("How about the styling", width),
    tinted("", width),
    tinted("second line", width),
    pad,
  ]);
  const row = prototype.render(width)[1] ?? "";
  assert.equal(visibleWidth(row), width);
  assert.equal(row.includes("╭"), false);
});

test("a disabled patch keeps the native lines", () => {
  const prototype = patch(["native"], false);
  assert.deepEqual(prototype.render(40), ["native"]);
});

test("a width too narrow for the rule keeps the native lines", () => {
  const prototype = patch(["native"]);
  assert.deepEqual(prototype.render(1), ["native"]);
});
