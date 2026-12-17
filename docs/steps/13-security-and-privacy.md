# 13. Security and privacy

## Implementation

Server-side token validation, owner filters, private storage and restricted database functions protect the course path. Set SCHOLARIZZ_REQUIRE_AUTH=true to gate the legacy tutor and narration endpoints.

## Code and contracts

lib/course/platform.js, lib/course/security.js, db/001_course_platform.sql.

## Acceptance check

Test unauthenticated access, cross-account access, expired tokens and signed upload ownership.

## Next improvement

Complete an independent security review, malware scanning, abuse protection and retention policies.
