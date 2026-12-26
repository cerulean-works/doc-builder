/**
 * Turns a computed color into plain `rgb()`. Browsers serialize `color-mix(in srgb, …)` as
 * `color(srgb r g b / a)`, which color parsers in libraries such as Mermaid reject.
 *
 * @param {string} color
 * @returns {string}
 */
export function toRgb(color) {
	const match = /^color\(srgb ([^)]+)\)$/.exec(color.trim());
	if (!match) return color;
	const [red, green, blue, alpha = 1] = match[1]
		.split(/[\s/]+/)
		.map((part) => (part === "none" ? 0 : Number(part)));
	const channels = [red, green, blue].map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255));
	return alpha === 1 ? `rgb(${channels.join(", ")})` : `rgba(${channels.join(", ")}, ${alpha})`;
}
