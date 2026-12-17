# 07. Shared knowledge

## Implementation

A fixed public-topic allowlist permits short-lived reuse of public research. Arbitrary lecture text and user identities are excluded from cache keys.

## Code and contracts

lib/course/knowledge.js.

## Acceptance check

An unknown private topic cannot be stored. Expired entries are not served.

## Next improvement

Expand the reviewed public catalog and add provenance and licensing review.
