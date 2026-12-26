<script lang="ts">
	import { onMount } from "svelte";
	import { toRgb } from "./cssColor.js";

	interface Props {
		/** base64 of the URI-encoded diagram source */
		code?: string;
		classNames?: string;
	}

	let { code = "", classNames = "" }: Props = $props();

	let svgMarkup = $state("");
	let error = $state("");
	let source = $state("");
	let renderCount = 0;
	const chartId = `mermaid-${Math.random().toString(36).slice(2, 11)}`;

	/**
	 * Mermaid can't parse every CSS color, such as the evening theme's `color-mix()`. An element
	 * that uses the token has the browser compute it.
	 */
	function themeVariables() {
		const root = document.documentElement;
		const probe = document.createElement("span");
		probe.style.display = "none";
		root.append(probe);
		const style = getComputedStyle(probe);
		const color = (name: string) => {
			probe.style.color = `var(${name})`;
			return toRgb(style.color);
		};
		const dark = root.classList.contains("dark-theme");
		const variables = {
			darkMode: dark,
			background: color("--c-paper"),
			fontFamily: style.getPropertyValue("--font-ui").trim() || "sans-serif",
			fontSize: "14px",
			primaryColor: color("--c-surface"),
			primaryTextColor: color("--c-ink"),
			primaryBorderColor: color("--c-muted"),
			secondaryColor: color("--c-paper"),
			tertiaryColor: color("--c-paper"),
			lineColor: color("--c-muted"),
			textColor: color("--c-ink"),
			mainBkg: color("--c-surface"),
			nodeBorder: color("--c-muted"),
			clusterBkg: color("--c-paper"),
			clusterBorder: color("--c-rule"),
			edgeLabelBackground: color("--c-paper"),
			noteBkgColor: color("--c-surface"),
			noteTextColor: color("--c-ink"),
			noteBorderColor: color("--c-rule"),
		};
		probe.remove();
		return variables;
	}

	async function render() {
		const current = ++renderCount;
		try {
			source = decodeURIComponent(atob(code));
			const { default: mermaid } = await import("mermaid");
			mermaid.initialize({
				startOnLoad: false,
				theme: "base",
				themeVariables: themeVariables(),
				securityLevel: "strict",
				fontFamily: "inherit",
				suppressErrorRendering: true, // the message below replaces Mermaid's own drawing
			});
			const { svg } = await mermaid.render(`${chartId}-${current}`, source);
			if (current === renderCount) {
				svgMarkup = svg;
				error = "";
			}
		} catch (e) {
			if (current === renderCount) {
				svgMarkup = "";
				error = e instanceof Error ? e.message : String(e);
			}
		}
	}

	onMount(() => {
		render();
		// Re-render when the Daylight/Evening theme changes.
		const observer = new MutationObserver(() => render());
		observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
		return () => observer.disconnect();
	});
</script>

<figure class="mermaid-chart {classNames}">
	<!-- mermaid output, rendered with securityLevel "strict" -->
	<div>{@html svgMarkup}</div>
	{#if error}
		<figcaption class="mermaid-error">
			<strong>Could not render this diagram.</strong>
			<code>{error}</code>
			<code>{source}</code>
		</figcaption>
	{/if}
</figure>
