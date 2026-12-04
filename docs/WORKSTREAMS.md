# Production-readiness workstreams

This inventory keeps the parallel review and implementation work separated. It is
intentionally concise; the audit reports are the detailed record of evidence,
decisions, and verification.

| Workstream | Branch | Owner | Scope | Shared files to avoid without coordination |
| --- | --- | --- | --- | --- |
| Security, privacy, and reliability | `develop/security-hardening` | Security specialist | Server authorization, care-space isolation, media/export access, invitation and consent integrity, AI boundaries, reminder dispatch | `src/lib/server/access.server.js`, `src/lib/auth-middleware.js`, `src/lib/fns/*`, `src/routes/api/*`, entity schemas |
| Feature completion | `develop/feature-completion` | Feature specialist | Capability matrix; search, priority board, memory intelligence, export/erasure and reminder lifecycle verification | Feature routes, feature components, `src/lib/fns/*` (coordinate for shared access helpers) |
| Product experience | `develop/product-experience` | Product specialist | UI/UX, respectful copy, responsive behaviour, keyboard and accessibility improvements | Shared app-shell/UI components and global CSS (coordinate before changes that affect feature behaviour) |

## Integration rules

- Every branch begins from `develop/production-readiness`; `main` is not changed.
- Use only synthetic data and do not deploy or modify production data.
- Server-side authorization is owned by the security workstream. Feature work must
  use existing access helpers or request a change rather than duplicating checks.
- Record tested behaviour and platform/configuration blockers in the corresponding
  audit report. Do not claim browser, scheduler, notification, or AI verification
  without executing it.
- The integration lead reviews every branch diff, runs lint/build checks, and
  resolves overlapping changes before merging.
