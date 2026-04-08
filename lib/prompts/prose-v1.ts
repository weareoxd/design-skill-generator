import type { PromptVersion } from "./types";

const SECTION_PROMPTS: Record<string, string> = {
  colors: "COLOR SYSTEM: Extract exact colors with hex values. List background, surface, text, accent, and border colors. Note which colors are never used.",
  components: "COMPONENTS: Identify every recurring component. Include specific px values for border-radius, shadow rules, padding density.",
  antipatterns: "ANTI-PATTERNS: List what this design explicitly avoids. What generic AI UI tropes does it reject? Be specific.",
  spacing: "SPACING & LAYOUT: Describe spatial rhythm, grid structure, consistent padding patterns, container widths.",
  iconography: "ICONOGRAPHY: Describe the icon style (outline, filled, duotone), size scale, stroke weight, whether icons are monochrome or colored, and when icons appear with vs without labels. If no icons are visible, say so.",
};

const ALWAYS_INCLUDED_PROMPTS = [
  `TYPOGRAPHY (always required): Identify font families, weights, and sizes for every text role visible — headings, body, labels, captions, UI text. Note forbidden font choices and any typographic rules this design enforces.`,

  `INTERACTION STATES (always required): For every interactive component (buttons, inputs, links, nav items), describe how it looks in each state: default, hover, focus, active, and disabled. Note color changes, border changes, and cursor. If a state isn't visible, note it and infer from the system.`,

  `MOTION & TRANSITIONS (always required): Describe any animations or transitions visible in the design. If there are none, explicitly state that this is a static system with no motion.`,

  `RESPONSIVE BEHAVIOUR (always required): Describe how the layout adapts across screen sizes. What collapses, stacks, or hides on smaller viewports. If only one viewport size is visible, note that and infer likely breakpoint behaviour from the layout structure.`,
];

function buildPrompt(opts: string[], skillName: string, screenCount: number, hasFigmaData: boolean): string {
  const selectedSections = opts.map((o) => SECTION_PROMPTS[o]).filter(Boolean).join("\n\n");
  const alwaysSections = ALWAYS_INCLUDED_PROMPTS.join("\n\n");
  const name = skillName || "design-system";

  const contextNote = hasFigmaData
    ? `You have been given structured design token data from Figma (colors, text styles, components) alongside rendered frame images. Use the structured data for exact values and the images for visual context, layout feel, and patterns the API doesn't capture.`
    : screenCount > 1
    ? `You have been given ${screenCount} screens from the same design system. Analyze them together — consistent patterns are system rules, variations are noted as such.`
    : `Analyze the uploaded design screenshot carefully.`;

  return `Output ONLY the SKILL.md file. No preamble, no analysis, no thinking out loud, no explanation before or after. Do not write sentences like "I'll analyze..." or "Here is the skill file". Start your response with the --- frontmatter delimiter and end it with the last line of the Quick reference table. Nothing else.

You are a senior design systems engineer. ${contextNote}

Extract the following:
${selectedSections}

${alwaysSections}

Output a complete SKILL.md. Be specific, opinionated, use real values.

---
name: ${name}
description: [1 sentence: when should an AI coding agent load this skill?]
---

# ${name}

[2-3 sentence overview of the design philosophy]

## Design personality

[Aesthetic direction, feel, reference points]

## Color system

[Colors with hex values, usage rules, what to never use]

## Typography

[Font families, hierarchy rules, forbidden choices]

## Component rules

[Every component with specific px values — radius, shadow, padding]

## Interaction states

[Per-component state specs — default, hover, focus, active, disabled]

## Motion & transitions

[Animations and transitions visible, or "no motion — this system is static"]

## Responsive behaviour

[How the layout adapts across breakpoints]

## Iconography

[Icon style, size scale, stroke weight, color rules, label rules]

## Spacing & layout

[Spatial rhythm, grid, density]

## Hard no — never do these

[Specific banned patterns]

## Quick reference

| Property | Value |
|----------|-------|
| Primary color | ... |
| Border radius | ... |
| Font | ... |
| Shadow | ... |
| Spacing base | ... |`;
}

const proseV1: PromptVersion = {
  id: "prose-v1",
  name: "Prose v1",
  description: "Gentler, prose-style output. Good for exploratory or narrative design documentation.",
  sectionPrompts: SECTION_PROMPTS,
  buildPrompt,
};

export default proseV1;
