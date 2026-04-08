import type { PromptVersion } from "./types";

const SECTION_PROMPTS: Record<string, string> = {
  colors: "COLOR SYSTEM: Extract exact colors with hex values. List background, surface, text, accent, and border colors. Note which colors are never used.",
  components: "COMPONENTS: Identify every recurring component. Include specific px values for border-radius, shadow rules, padding density. Reference CSS variables from tokens.css rather than hardcoding hex values.",
  antipatterns: "ANTI-PATTERNS: List what this design explicitly avoids. What generic AI UI tropes does it reject? Be specific.",
  spacing: "SPACING & LAYOUT: Describe spatial rhythm, grid structure, consistent padding patterns, container widths. Reference CSS variables from tokens.css.",
  iconography: "ICONOGRAPHY: Describe the icon style (outline, filled, duotone), size scale, stroke weight, whether icons are monochrome or colored, and when icons appear with vs without labels. If no icons are visible, say so.",
};

const ALWAYS_INCLUDED_PROMPTS = [
  `TYPOGRAPHY (always required): Identify font families, weights, and sizes for every text role visible — headings, body, labels, captions, UI text. Note forbidden font choices and any typographic rules this design enforces.`,

  `INTERACTION STATES (always required): For every interactive component (buttons, inputs, links, nav items), describe how it looks in each state: default, hover, focus, active, and disabled. Note color changes, border changes, and cursor. If a state isn't visible, note it and infer from the system.`,

  `MOTION & TRANSITIONS (always required): Describe any animations or transitions visible in the design. If there are none, explicitly state that this is a static system with no motion.`,

  `RESPONSIVE BEHAVIOUR (always required): Describe how the layout adapts across screen sizes. What collapses, stacks, or hides on smaller viewports. If only one viewport size is visible, note that and infer likely breakpoint behaviour from the layout structure.`,

  `SEMANTIC COLOR GROUPS (always required): Look for colors that are used as a system — where the same set of colors appears repeatedly to represent categories, states, or entity types. Document each as a named group.

Format:
Named color groups:
  family:
    background: #d6ede6
    text: #1a2b4a
    accent: #2e7d5e
    button: #1a2b4a
  criminal:
    background: #d6e8f5
    text: #1a2b4a
    accent: #1a56a0
    button: #1a2b4a
  /* etc */

If no semantic color groups exist, write "No semantic color groups — single theme system".

Also add each semantic color to the :root {} block in tokens.css using the group name as a prefix:
  --color-family-bg: #d6ede6;
  --color-family-text: #1a2b4a;
  --color-family-accent: #2e7d5e;
  --color-criminal-bg: #d6e8f5;
  /* etc */`,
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

Output exactly two files separated by delimiters. First the tokens.css file preceded by ===TOKENS_CSS===, then the SKILL.md preceded by ===SKILL_MD===. No other text. Nothing before ===TOKENS_CSS=== and nothing after the last line of the SKILL.md.

You are a senior design systems engineer. ${contextNote}

Extract the following:
${selectedSections}

${alwaysSections}

The tokens.css file must be a complete :root {} block containing every extracted value as a CSS custom property — colors, font sizes, font weights, spacing values, border radii, shadow definitions, z-index scale. Group them with comments:

/* Colors */
--color-nav-bg: #1a2b4a;

/* Typography */
--font-size-heading: 32px;
--font-weight-heading: 700;

/* Spacing */
--spacing-card-padding: 20px 24px;
--spacing-section-gap: 32px;

/* Components */
--card-border-radius: 0px;
--card-shadow: none;

/* Semantic color groups */
--color-{group}-bg: ...;
--color-{group}-text: ...;
--color-{group}-accent: ...;
--color-{group}-button: ...;

The SKILL.md should reference these variables throughout rather than hardcoding hex values.

Output structure:

===TOKENS_CSS===
:root {
  /* Colors */
  --color-...: ...;

  /* Semantic color groups */
  --color-{group}-bg: ...;
  --color-{group}-text: ...;
  --color-{group}-accent: ...;

  /* Typography */
  --font-size-...: ...;

  /* Spacing */
  --spacing-...: ...;

  /* Components */
  --...: ...;
}
===SKILL_MD===
---
name: ${name}
description: [1 sentence: when should an AI coding agent load this skill?]
---

# ${name}

[2-3 sentence overview of the design philosophy]

## Design personality

[Aesthetic direction, feel, reference points]

## Color system

[Colors with token names and hex values, usage rules, what to never use]

## Semantic color groups

[Named groups with background, text, accent, and button colors per category.
Or "No semantic color groups — single theme system" if not applicable.]

## Typography

[Font families, hierarchy rules, forbidden choices]

## Component rules

[Every component with specific px values — radius, shadow, padding — using var(--token-name)]

## Interaction states

[Per-component state specs — default, hover, focus, active, disabled]

## Motion & transitions

[Animations and transitions visible, or "no motion — this system is static"]

## Responsive behaviour

[How the layout adapts across breakpoints]

## Iconography

[Icon style, size scale, stroke weight, color rules, label rules]

## Spacing & layout

[Spatial rhythm, grid, density — using var(--token-name)]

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
