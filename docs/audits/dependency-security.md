# Dependency security verification

Checked 2026-10-15 with pnpm 10.20.0 against the committed lockfile. `pnpm audit --prod` reports zero known vulnerabilities after the remediation batch. This is registry advisory coverage, not a proof that every dependency is safe.

- NextAuth stays on patched stable v4.24.15 with its official `@next-auth/prisma-adapter` 1.0.7 (declared peers include NextAuth v4 and Prisma >=3). Removed the obsolete `@auth/prisma-adapter` that pulled in Auth.js core 0.28.0. The removed core was flagged by [GHSA-7rqj-j65f-68wh](https://github.com/advisories/GHSA-7rqj-j65f-68wh); this app uses Google OAuth, not the advisory's passwordless email flow. Real-session browser checks pass; a real Google OAuth callback remains a release check.
- Sharp upgraded to 0.35.5. Compatible transitive patches refreshed. Explicit Webpack dev dependency resolves the previously stale MDX peer. Overrides pin Webpack 5.111.1, ws 8.22.0, mysql2 3.24.6 and deepmerge-ts 8.0.2 until upstream ranges catch up. Prisma generation, migration/restore tests, build and application regressions verify the overridden graph. Reassess/remove overrides as upstream releases permit.
- 2026-12-29 refresh for new advisories: es-toolkit moved to 1.54.0 inside the range Recharts allows. The mysql2 override is now `^3.25.0` (3.27.0 locked) because Prisma 7 pins 3.15.3. `htmlparser2@10>domutils` is overridden to `^4.1.0`: the fix only exists in domutils 4, and html-to-text 10 still requires htmlparser2 10. html-to-text uses only the htmlparser2 parser, not domutils, and the HTML and plain text of all ten email templates are byte-identical before and after. Remove that override once html-to-text accepts htmlparser2 12.
- Blog frontmatter uses dependency-free `yaml` 2.9.1 with core schema, unique keys and disabled aliases. The old gray-matter/js-yaml/argparse chain is removed from runtime.

The full audit still reports two **development-only**, unpatched advisories:

| Package/path | Advisory | Exposure and action |
|---|---|---|
| braces 3.0.3 via @next/eslint-plugin-next → fast-glob → micromatch | [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm), high | Nested glob patterns can exhaust the stack. Lint globs/config come from this repository, never HTTP input. Do not run untrusted lint configuration with secrets. Track upstream fix. |
| sprintf-js 1.0.3 via Jest → load-nyc-config → js-yaml → argparse | [GHSA-hp3w-g68c-fv3c](https://github.com/advisories/GHSA-hp3w-g68c-fv3c), moderate | Untrusted precision format strings can throw. Used by development config/CLI dependencies, not request handling. Keep config/CLI format input trusted; track upstream fix. |

No advisory is suppressed in pnpm configuration. CI checks runtime advisories; periodically run the full audit to review these remaining tool findings. Dependency scans require network access and can change independently of source changes.
