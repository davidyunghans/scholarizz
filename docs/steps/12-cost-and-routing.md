# 12. Cost and routing

## Implementation

The planner enforces a configurable section cap and workers reserve a per-user daily section allowance. Optional authenticated tutor access has a per-user daily request limit. Provider fallback remains available.

## Code and contracts

lib/course/budget.js, lib/course/security.js.

## Acceptance check

A course exceeding the configured section limit stops before lesson generation.

## Next improvement

Add token-level cost accounting, per-course spend reservations and rate limits for all public endpoints.
