# Technical reference

How Visual Forge is built, for someone who wants to change it. The [design spec](./superpowers/specs/2026-12-16-visual-forge-design.md) is the source of truth and holds the reasons.

## The idea

One JSON file, `spec.json`, describes a visual: its fields, its regions and its format pane settings. People change it on the canvas, agents change it as a file, and everything else is made from it. One drawing kernel reads it, in the preview and in the packaged visual, so what you approve is what ships.

```
 studio (React) ──HTTP, WebSocket──> local server ──> ProjectStore ──> project folder
      │                                  │
      │ sandboxed frame                  ├─> AgentBridge ──> your agent's command line
      └─> kernel + pretend report        ├─> builder ──> Microsoft's pbiviz tool ──> .pbiviz
                                         └─> test-publisher ──> Desktop or a workspace
```

## Packages

| Folder | Does |
|---|---|
| `packages/spec` | Types, JSON Schema, the checks on a layout, sketch to layout |
| `packages/kernel` | Draws a layout with Vega-Lite, Vega and D3. Vega runs in interpreter mode, because Power BI allows no `eval` |
| `packages/dummy-data` | Seeded sample rows, and reading `sample.csv` |
| `packages/fake-host` | The sandboxed preview frame, the pretend report, and the picture in four views |
| `packages/store` | The only code that touches project files. Versions, undo, watching for edits, recent visuals |
| `packages/visual-template` | The Power BI side of a packaged visual |
| `packages/builder` | The gates, generating the project, running `pbiviz`, checking the result |
| `packages/agent-bridge` | The only code that runs an agent. Presets, tasks, checking answers, retrying once |
| `packages/test-publisher` | Makes the test report, opens Desktop, publishes to a workspace |
| `apps/server` | Every operation on one visual (`forge.ts`), and the local server (`server.ts`) |
| `apps/studio` | The screens |
| `apps/cli` | The `visual-forge` command |

Node runs the TypeScript files directly. Only the studio and the code that ships inside a visual are bundled.

## How an agent request runs

1. The server writes a task folder, `.forge/tasks/<id>/`, with `task.md`, the message, the guides, the schema, examples, and what fits the request: the conversation, an error, a picture of the visual, or what you moved.
2. It runs your agent in the project folder with a one-line prompt that points at `task.md`. What you typed never goes on the command line.
3. The agent writes `forge-reply.json`, and a new `spec.json` or files in `candidates/` if the request calls for them.
4. The bridge checks every file against the schema and the rules. Files the agent was not asked to write are reported, and project files it changed are put back.
5. If something is wrong, the agent gets the errors and one more try. If that fails too, the project goes back to how it was.

The guides are the Markdown files in [`skills/visual-forge/references`](../skills/visual-forge/references). Each starts with a `description`. A chart guide also has `names`, and when a message contains one of them, also with a typo, the bridge puts that guide first. Edit a guide, run `npm run install-app`, and the app uses it.

## The local server

It listens on `127.0.0.1` only and refuses requests whose `Host` or `Origin` is not its own. One long task runs at a time.

| Area | Routes |
|---|---|
| Home | `GET /api/home`, `POST /api/home`, `POST /api/open`, `POST /api/new`, `POST /api/forget`, `POST /api/folders` |
| The open visual | `GET /api/project`, `PUT /api/spec`, `PUT /api/fields`, `PUT /api/draft`, `POST /api/undo`, `POST /api/redo`, `POST /api/sketch`, `POST /api/accept`, `POST /api/rows` |
| The assistant | `POST /api/ask`, `POST /api/refine-moves`, `POST /api/questions`, `POST /api/review`, `POST /api/chat/clear` |
| Settings | `GET /api/agents`, `PUT /api/agent`, `POST /api/agent/check`, `POST /api/agent/sign-in` |
| Build and test | `POST /api/build`, `POST /api/test`, `GET /api/download` |
| Live updates | WebSocket `/events` |

## Safety

- **Preview:** the visual runs in a frame with `sandbox="allow-scripts"` and a policy that blocks all network access.
- **Custom drawing code:** it is linted before it runs or ships. That catches mistakes. The sandbox, here and in Power BI, is what contains it.
- **Agents:** the presets allow reading and writing files in the project, and no shell for Claude Code and Copilot. Codex runs in its own sandbox, limited to the project folder.
- **Other people's visuals:** a project's own `forge.config.json` cannot bring a command or ask for your API key.
- **Keys:** none are stored. API keys in the environment are hidden from the agent unless you choose to use them.

## Tests

| Command | Covers |
|---|---|
| `npm test` | Layout checks, the bridge with a stand-in agent, the builder, recent visuals and repair |
| `npm run test:browser` | The kernel with `eval` blocked, every chart guide at two sizes, the pretend report, the whole studio |
| `npm run test:build` | Real packages, run against a mock Power BI host |
| `node tests/desktop-acceptance.ts <file.pbip>` | Clicks and drags in Power BI Desktop |

The spec in each chart guide is the one the tests draw, so a guide cannot show something that does not work.

## Changing the layout spec

Change `packages/spec/src/types.ts`, then run `node packages/spec/src/make-schema.ts`. Update the examples, [`layout-spec.md`](../skills/visual-forge/references/layout-spec.md) and `SKILL.md` in the same commit.

## Pictures and video

`npm run docs:media` drives the real app with your own agent and records everything in `docs/images`. It needs `ffmpeg`. Add `-- stills` to make only what needs no agent.
