/**
 * Settings-object loading for the pi-custom-tool-render key.
 * The extension reads pi.getSettings(), not a config file.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { loadToolDisplayConfigFromSettings } from "../src/config-store.ts";

test("diff settings are applied and obsolete result and intent keys are ignored", () => {
  const loaded = loadToolDisplayConfigFromSettings({
    "pi-custom-tool-render": {
      version: 2,
      intent: { maxLength: 40 },
      toolCalls: { bashCommandPreviewRows: 2 },
      results: { mode: "hidden", previewRows: 4 },
      diff: { layout: "unified", collapsedRows: 8 },
    },
  });
  assert.equal(loaded.error, undefined);
  assert.equal(loaded.notice, undefined);
  assert.equal(loaded.config.diffViewMode, "unified");
  assert.equal(loaded.config.diffCollapsedRows, 8);
  assert.equal("toolIntent" in loaded.config, false);
  assert.equal("resultMode" in loaded.config, false);
});

test("a missing key uses defaults", () => {
  const loaded = loadToolDisplayConfigFromSettings({ theme: "system" });
  assert.equal(loaded.error, undefined);
  assert.equal(loaded.config.diffViewMode, "auto");
});

test("popupCloseEvents is the settings list, with duplicates and non-strings skipped", () => {
  const loaded = loadToolDisplayConfigFromSettings({
    "pi-custom-tool-render": {
      version: 2,
      popupCloseEvents: ["questionnaire:waiting", "", 1, "questionnaire:waiting", "other:event"],
    },
  });
  assert.equal(loaded.error, undefined);
  assert.deepEqual(loaded.config.popupCloseEvents, [
    "questionnaire:waiting",
    "other:event",
  ]);
});

test("a missing popupCloseEvents list closes on nothing", () => {
  const loaded = loadToolDisplayConfigFromSettings({
    "pi-custom-tool-render": { version: 2, diff: { layout: "unified" } },
  });
  assert.deepEqual(loaded.config.popupCloseEvents, []);
  assert.equal(loaded.config.diffViewMode, "unified");
});

test("a non-array popupCloseEvents is an error and closes on nothing", () => {
  const loaded = loadToolDisplayConfigFromSettings({
    "pi-custom-tool-render": {
      version: 2,
      popupCloseEvents: "questionnaire:waiting",
      diff: { layout: "split" },
    },
  });
  assert.equal(
    loaded.error,
    "pi-custom-tool-render.popupCloseEvents: expected an array of event names",
  );
  assert.deepEqual(loaded.config.popupCloseEvents, []);
  assert.equal(loaded.config.diffViewMode, "split");
});
