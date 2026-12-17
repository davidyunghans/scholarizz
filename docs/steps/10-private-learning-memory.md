# 10. Private learning memory

## Implementation

Course ownership and section-level practice counts are stored privately. Review recommendations derive from these counts.

## Code and contracts

db/001_course_platform.sql, lib/course/api.js.

## Acceptance check

One account cannot retrieve another account’s course or progress. Deleting a course removes related database records.

## Next improvement

Add explicit preference consent, retention settings and verified assessment results.
