import assert from "node:assert/strict";
import test from "node:test";
import { toRgb } from "./cssColor.js";

test("color(srgb …), as browsers compute color-mix(), becomes rgb()", () => {
	assert.equal(toRgb("color(srgb 0.0381176 0.0384314 0.0390588)"), "rgb(10, 10, 10)");
	assert.equal(toRgb("color(srgb 1 0.5 0 / 0.25)"), "rgba(255, 128, 0, 0.25)");
	assert.equal(toRgb("color(srgb none 1.2 -0.1)"), "rgb(0, 255, 0)");
});

test("colors that are plain already stay as they are", () => {
	assert.equal(toRgb("rgb(246, 247, 248)"), "rgb(246, 247, 248)");
	assert.equal(toRgb("rgba(6, 16, 36, 0.6)"), "rgba(6, 16, 36, 0.6)");
});
