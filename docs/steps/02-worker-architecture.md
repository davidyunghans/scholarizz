# 02. Worker architecture

## Implementation

The worker claims one durable job per tick and dispatches extraction, planning or lesson generation. Each stage returns output and child jobs.

## Code and contracts

lib/course/worker.js, api/course.js.

## Acceptance check

A repeated tick cannot publish duplicate section jobs. A crashed worker can recover after its lease expires.

## Next improvement

Separate each stage into independently scaled worker services as load grows.
