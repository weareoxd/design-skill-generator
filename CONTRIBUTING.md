# Contributing

Thanks for your interest in contributing. Here's how to get involved.

## Reporting bugs

Open an issue with a clear description of the problem, steps to reproduce it, and what you expected to happen. Include the model used and any relevant input (screenshot, Figma URL) if applicable.

## Suggesting features

Open an issue before writing any code. Describe the use case and why it's not covered by the current behaviour. This avoids wasted effort on changes that don't fit the project's direction.

## Submitting a pull request

1. Fork the repo and create a branch from `main`
2. Make your changes — keep the scope focused; one concern per PR
3. Test locally with `npm run dev`
4. Open a pull request with a clear description of what changed and why

For prompt changes (`lib/prompts/`), include before/after examples of generated output so the impact is easy to review.

## Code style

Run `npm run lint` before submitting. No special conventions beyond what the linter enforces.

## Commit messages

Use the imperative mood and keep the subject line under 72 characters (e.g. `Fix section ordering in spec-v1 output template`). No need for conventional commits prefixes unless you prefer them.
