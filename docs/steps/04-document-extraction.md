# 04. Document extraction

## Implementation

PDF text is extracted in batches. PowerPoint slide and note text and Word XML text are extracted from bounded ZIP archives. Text and Markdown are supported.

## Code and contracts

lib/course/extraction.js.

## Acceptance check

A mixed 150-page PDF preserves page references and produces all readable sections.

## Next improvement

Add OCR, slide rendering, equation recognition and figure extraction. Current server extraction is text only.
