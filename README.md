# skill-gen

Extracts a `SKILL.md` design system file from a screenshot or description, using Claude.

## Local dev

```bash
cp .env.example .env.local
# add your ANTHROPIC_API_KEY to .env.local

npm install
npm run dev
# → http://localhost:3000
```

## Docker

```bash
docker build -t skill-gen .
docker run -p 3000:3000 -e ANTHROPIC_API_KEY=sk-ant-... skill-gen
```

## ECS deployment

1. **Build and push to ECR**
```bash
aws ecr create-repository --repository-name skill-gen
docker build -t skill-gen .
docker tag skill-gen:latest <account>.dkr.ecr.<region>.amazonaws.com/skill-gen:latest
docker push <account>.dkr.ecr.<region>.amazonaws.com/skill-gen:latest
```

2. **Store the API key in Secrets Manager**
```bash
aws secretsmanager create-secret \
  --name skill-gen/anthropic-api-key \
  --secret-string "sk-ant-..."
```

3. **ECS task definition** — set the environment variable:
```json
{
  "environment": [],
  "secrets": [
    {
      "name": "ANTHROPIC_API_KEY",
      "valueFrom": "arn:aws:secretsmanager:<region>:<account>:secret:skill-gen/anthropic-api-key"
    }
  ]
}
```

4. **Port mapping**: container port `3000`, host port `3000` (or behind an ALB on 80/443).

## How the API key works

The key lives only in the Next.js server process — it's used in `app/api/generate/route.ts` which runs server-side. The browser never sees it. For ECS, pull it from Secrets Manager rather than hardcoding it in the task definition.

## Output

The generated `SKILL.md` can be placed at:
- `CLAUDE.md` (Claude Code auto-reads this)
- `.claude/skills/design-system.md` (referenced from CLAUDE.md)
- `.cursorrules` (Cursor)
- `.github/copilot-instructions.md` (GitHub Copilot)
