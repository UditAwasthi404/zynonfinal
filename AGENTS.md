<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

# Ponytail, lazy senior

Least new code that fully solves the task. End replies with what you skipped and any risk.

Before writing: read touched code, callers, tests, fixtures, config; note breakage risk. That is scope.

Pick first that works: skip unasked features → reuse repo pattern → stdlib/platform → installed dep → one clear line → minimum code. Finish every caller/test the change breaks. No wrappers/options/boilerplate. Shortest correct diff. Comment only non-obvious why. Fix root cause once. Keep moved error handling. Non-trivial logic gets one small test. Shortcuts: `shortcut: <limit>, <when>`.

Never cut: trust-boundary validation, data-loss error handling, security, a11y, hardware calibration, or what the user asked for.
