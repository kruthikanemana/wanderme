# UI comments for coding agents

kru can leave comments on live elements of WanderMe. Each comment carries the JSX
source `file:line`, the React component names, the element's text, a CSS selector,
the page URL and the screen size, so an agent can find and change the right code.

## Where the toolbar shows

| Where | Toolbar | `data-src` stamps | Source maps | Minified |
| --- | --- | --- | --- | --- |
| `bun run dev` (local) | yes | yes | yes (dev) | no |
| Vercel preview deploys (`VERCEL_ENV=preview`) | yes | yes | yes | no |
| `VITE_AGENT_TOOLS=1 bun run build` | yes | yes | yes | no |
| Production (`wanderme-jet.vercel.app`) and plain `bun run build` | no | no | no | yes |

Production never ships the toolbar code, file paths or source maps (the repo is private).
Vercel previews on Hobby sit behind Vercel login, so only kru sees them.

## Using it

1. Press **💬 Comment** (bottom left) or Alt+C, then tap an element. Esc cancels.
2. Write what should change. **Bigger area** selects the parent if you hit a small span.
3. Comments stay in this browser (localStorage) until sent. Tap the count to see them.
4. **File GitHub issue** opens a prefilled issue in this repo labelled `ui-comment`;
   press Submit there. **Copy markdown** is for pasting straight into a Claude thread.

## For agents

Read open comments:

```sh
gh api "repos/kruthikanemana/wanderme/issues?labels=ui-comment&state=open"
```

Each `### n.` block is one comment. `Source` is where the element's JSX lives; `Inside`
lists the wrapping files. Fix, open a PR that says `Fixes #<issue>`, and do not close
the issue yourself before kru has seen the change.

## How it works

- `tools/stamp-source.mjs`: Babel plugin adding `data-src="path:line"` to HTML elements.
- `src/agent-comments/capture.ts`: reads stamps, React fiber names, selector; builds markdown and the issue link.
- `src/agent-comments/AgentComments.tsx`: the toolbar, mounted in its own React root from `src/main.tsx`.
- Map markers are rendered in separate React roots, so their component list is short; the `data-src` trail still points at the right file.
