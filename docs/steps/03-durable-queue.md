# 03. Durable queue

## Implementation

PostgreSQL stores job state, attempts, leases and outputs. SQL functions claim with SKIP LOCKED and commit outputs and child jobs together. The protected tick endpoint requires an external scheduler.

## Code and contracts

db/001_course_platform.sql, lib/course/platform.js.

## Acceptance check

Close the browser during a course and verify progress continues. Inject a crash and verify the job resumes after lease expiry.

## Next improvement

Add queue delivery metrics, dead-letter tooling and scheduler alerts.
