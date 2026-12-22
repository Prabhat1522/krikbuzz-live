# Contributing to Krikbuzz Live

Thanks for your interest in contributing to Krikbuzz Live.

## Local Setup

1. Fork and clone the repository.
2. Install dependencies:
   ```bash
   npm run install:all
   ```
3. Copy `.env.example` to `.env` and start MongoDB locally.
4. Run the server and client in separate terminals:
   ```bash
   npm run dev:server
   npm run dev:client
   ```

## Workflow

- Create a feature branch from `main` (for example, `feat/fall-of-wickets-chart` or `fix/over-lock-edge-case`).
- Keep commits focused and follow [Conventional Commits](https://www.conventionalcommits.org/):
  - `feat(<scope>): ...`
  - `fix(<scope>): ...`
  - `docs: ...`
  - `test: ...`
  - `chore: ...`
- Never commit `.env` files, API keys, JWT secrets, or production credentials.

## Verification Before Opening a Pull Request

```bash
npm test
npm run build
```

Include a short description of what changed and the output of any relevant tests.
