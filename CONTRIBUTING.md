# Contributing to Store Signal

Thank you for helping. This guide shows how to set up the project, make a change and open a pull request.

## Set up

You need Node.js 22.

```sh
npm install
npm --prefix static/dashboard install
npm --prefix static/dashboard run dev
```

Open <http://localhost:5173>. The preview runs the real services with sample data in memory, so you do not need a Jira site for most changes.

## Where code goes

| Folder | Put here |
| --- | --- |
| `src/domain` | Business rules. Plain JavaScript with no Forge imports |
| `src/services` | One complete flow, such as a transfer or an incident |
| `src/adapters` | Code that talks to Forge storage, Jira, Confluence or Google |
| `src/handlers` | Entry points for events, Rovo actions, pages and the timer |
| `static/dashboard` | The head office page, in React |
| `test` | Tests, named after the file they test |

The domain rules must not import from the other folders. See [docs/architecture.md](docs/architecture.md) for more.

## Before you open a pull request

```sh
npm test         # every test must pass
npm run check    # the Forge code must bundle
npm --prefix static/dashboard run build
```

- Add a test for every new rule or bug fix.
- Keep one change per pull request.
- Write commit messages as a short sentence that says what the change does, such as `Skip stores that are closed`.
- Never commit API keys, tokens or a `.env` file. Use `forge variables set --encrypt`.
- Write text that people see in simple English.

## Report a problem

Use the issue forms on GitHub. To report a security problem, follow [SECURITY.md](SECURITY.md) and do not open a public issue.
