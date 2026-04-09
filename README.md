# Design Skills Generator

AI agents that generate UI are working blind. They invent color values, get spacing wrong, and produce components that look nothing like your design system — not because the model isn't capable, but because it lacks the right context. Design files encode intent visually, and style guides are written for human designers. Neither gives an agent what it actually needs: a clear, reasoned description of how your design system behaves.

Design Skills Generator bridges that gap. Give it a screenshot, a Figma URL, or a description of your design system, and it produces a `SKILL.md` — a structured, agent-readable file that captures your visual language: how color is used semantically, what spacing rules apply, which patterns are off-limits, and why. Drop it into your project and any AI coding agent picks it up automatically, before a component library exists, before anything is built.

![Design Skills Generator](docs/images/design-skills-gen.png)

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | Enables Claude models |
| `OPENAI_API_KEY` | No | Enables OpenAI models in the UI |
| `GOOGLE_API_KEY` | No | Enables Google Gemini models in the UI |

All keys are server-side only — used in `app/api/generate/route.ts` and never exposed to the browser.

## Local dev

```bash
cp .env.example .env.local
# add API keys to .env.local

npm install
npm run dev
# → http://localhost:3000
```

## Docker

```bash
docker build -t design-skills-gen .
docker run -p 3000:3000 \
  -e ANTHROPIC_API_KEY=sk-ant-... \
  -e OPENAI_API_KEY=sk-... \
  design-skills-gen
```

## Output

Place the generated `SKILL.md` at `.agents/skills/` — this location is picked up automatically across AI coding tools.
