# agents.md

## Stack Summary

A Next.js 15 application built with TypeScript and React that integrates multiple AI provider SDKs (Anthropic, OpenAI, Google Generative AI) for design-skill generation, containerised with Docker.

## Directory Structure

```
app/             # Next.js App Router pages and API routes
components/      # Reusable React UI components
lib/             # Shared utility and helper code
docs/            # Project documentation
.next/           # Next.js compiled build output (generated)
node_modules/    # Installed npm dependencies
Dockerfile       # Container image definition
next.config.js   # Next.js runtime configuration
tsconfig.json    # TypeScript compiler options
package.json     # Project manifest, dependencies, and scripts
next-env.d.ts    # Next.js TypeScript ambient declarations
.env.example     # Environment variable template
```

## Key Commands

- **Install:** `npm install`
- **Dev server:** `next dev`
- **Build:** `next build`

## Installed Skills

| Skill | Description |
|---|---|
| `feature-implementation-plan` | Transform a tech-agnostic feature specification (title, description, acceptance criteria) into a codebase-specific implementation plan. Use when the user has a defined feature and wants a concrete plan for implementing it in their repo. Designed for use with Claude Code. Common triggers include "plan this feature", "how would I implement this", "create an implementation plan", or when the user provides a feature spec and wants to know how to build it in their codebase. |
| `react-best-practices` | React and Next.js performance optimization and documentation guidelines. This skill should be used when writing, reviewing, refactoring, or documenting React/Next.js code to ensure optimal performance patterns and clear documentation. Triggers on tasks involving React components, Next.js pages, data fetching, bundle optimization, performance improvements, or documentation generation (JSDoc, specs, project overviews). |
| `refine-feature` | Transform rough, unstructured feature ideas into well-defined, implementation-ready features with clear scope and acceptance criteria. Use when the user asks to refine, clarify, break down, or scope feature ideas for their applications or projects. Common triggers include "help me refine this feature", "break down this idea", "scope this feature", or when the user provides unstructured notes about what they want to build. |

## Installed Agents

| Agent | Description |
|---|---|
| `codebase-onboarder` | Use this agent when a developer needs to be onboarded to an unfamiliar codebase, repository, or project. This agent acts as a senior developer guide, progressively walking the user through the most important aspects of the codebase — starting with the essentials and letting the user steer deeper exploration.\n\nExamples:\n<example>\nContext: A developer has just joined a project and wants to understand the codebase.\nuser: "I just joined this project. Can you help me understand what's going on here?"\nassistant: "I'll launch the codebase-onboarder agent to give you a senior dev walkthrough of this project."\n<commentary>\nThe user is new to the codebase and needs orientation. Use the codebase-onboarder agent to provide a structured, progressive exploration guide.\n</commentary>\n</example>\n\n<example>\nContext: A developer is picking up a project they haven't touched in months.\nuser: "I haven't worked on this repo in 6 months. Give me a refresher on how it's structured."\nassistant: "Let me use the codebase-onboarder agent to walk you through the key parts of this codebase again."\n<commentary>\nThe user needs re-orientation to a codebase they've lost context on. The codebase-onboarder agent is ideal for this progressive re-introduction.\n</commentary>\n</example>\n\n<example>\nContext: A developer wants to understand a specific subsystem before diving into a task.\nuser: "Before I start working on the auth system, help me understand how this codebase is laid out."\nassistant: "I'll use the codebase-onboarder agent to orient you to the overall structure before we dive into auth."\n<commentary>\nThe user wants foundational orientation before tackling a specific task. Use the codebase-onboarder agent to provide the necessary context.\n</commentary>\n</example> |
