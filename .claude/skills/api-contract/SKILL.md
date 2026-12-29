---
name: api-contract
description: Use when defining or changing a request/response shape between frontend and backend, shared DTOs, or Zod contract schemas.
---

# API Contract Rules

## Single source of truth
- All DTOs/request/response shapes live in `/packages/shared-types` as Zod schemas, with TypeScript types inferred from them (`z.infer<...>`).
- Frontend and backend import the SAME schema file — never hand-write a parallel type on either side.

## Shape conventions
- Every endpoint declares a request schema and a response schema, even if trivial.
- Pagination response shape: `{ items, nextCursor?, total? }`.
- Error response shape: `{ code, message, details? }` (see `error-handling-logging`).

## Naming
- JSON fields: camelCase. URL segments: kebab-case. Routes: plural nouns.

## Change discipline
- A breaking change to a shared schema requires updating both consumers in the same PR — the type system will catch drift if you don't skip this.
