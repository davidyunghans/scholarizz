# 05. Curriculum planning

## Implementation

The planner groups location-tagged elements into bounded sections with stable IDs. The tutor generates section explanations and practice prompts.

## Code and contracts

lib/course/curriculum.js.

## Acceptance check

Replanning identical input yields identical section keys and page references.

## Next improvement

Replace fixed-size grouping with topic segmentation and prerequisite graphs.
