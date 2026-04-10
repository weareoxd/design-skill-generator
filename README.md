<div align="center">

<img src="docs/images/oxd-space.png" alt="OXD" />

# Design Skills Generator

Turn a screenshot or Figma URL into a `SKILL.md` — a structured file that gives AI coding agents accurate context about your design system before a component library exists.

[![License: MIT](https://img.shields.io/badge/license-MIT-black.svg)](LICENSE)
[![Last Commit](https://img.shields.io/github/last-commit/weareoxd/design-skill-generator)](https://github.com/weareoxd/design-skill-generator/commits/main)
[![Issues](https://img.shields.io/github/issues/weareoxd/design-skill-generator)](https://github.com/weareoxd/design-skill-generator/issues)

[Report Bug](https://github.com/weareoxd/design-skill-generator/issues) · [Request Feature](https://github.com/weareoxd/design-skill-generator/issues)

<img src="docs/images/design-skills-gen.png" alt="Design Skills Generator screenshot" width="500" />

</div>

## About

AI agents generating UI work blind — they invent color values, get spacing wrong, and produce components that look nothing like your design system. Not because the model isn't capable, but because it has no context.

Design Skills Generator gives it that context. Upload a screenshot or Figma URL and it produces a `SKILL.md` capturing your visual language: how color is used semantically, what spacing rules apply, which patterns are off-limits, and why. Drop the file into your project and any AI coding agent picks it up automatically.



## Quickstart

**Prerequisites:** Node.js 18+, an Anthropic API key ([get one here](https://console.anthropic.com/))

```bash
cp .env.example .env.local
# add your ANTHROPIC_API_KEY to .env.local

npm install
npm run dev
# → http://localhost:3000
```

Upload a screenshot or paste a Figma URL, select which sections to extract, and download the generated `SKILL.md`.



## Place the output

```
your-project/
└── .agents/
    └── skills/
        └── your-design-system/
            ├── SKILL.md
            └── tokens.css
```

The `.agents/skills/` path is picked up automatically by Claude Code and other AI coding tools.



## Environment variables

| Variable | Required | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | Powers generation (Claude models) |
| `OPENAI_API_KEY` | No | Enables OpenAI models in the model picker |
| `GOOGLE_API_KEY` | No | Enables Gemini models in the model picker |

All keys are server-side only and never exposed to the browser.



## Docker

```bash
docker build -t design-skills-gen .
docker run -p 3000:3000 \
  -e ANTHROPIC_API_KEY=sk-ant-... \
  design-skills-gen
```



## What it does and doesn't do

**Does:** Extract visual rules from screenshots and Figma frames — colors, typography, spacing, component patterns, navigation, iconography, and anti-patterns — and write them as agent-readable markdown with a companion `tokens.css`.

**Doesn't:** Generate component code, sync with your design tool in real time, or replace a full design token pipeline. It's a one-shot extraction tool, not a live bridge.



## Development

```bash
npm run dev     # start dev server
npm run build   # production build
npm run lint    # lint
```

Prompts live in `lib/prompts/`. There are two prompt strategies — `spec-v1` (structured CSS specs) and `prose-v1` (narrative style) — each in their own file with extraction instructions and an output template.



## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.



## License

MIT — see [LICENSE](LICENSE).
