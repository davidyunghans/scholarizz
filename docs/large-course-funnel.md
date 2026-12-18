# Large course uploads and research funnel

## Upload

The chat composer and course library accept PDF, PPTX, DOCX, TXT and MD files up to 500 MiB each. The browser uploads signed private 20 MiB parts directly to Supabase Storage. This keeps each object below the Free plan's 50 MB global limit. A course is queued only after the server checks each part's size. Failed uploads appear in the library and can be deleted before retrying. Individual interrupted uploads currently restart from the beginning.

## Processing

1. Sign in and attach a file in chat, or upload from the library.
2. The worker extracts text in batches, preserving page or slide labels.
3. The planner groups material into sections and queues individual lessons.
4. Each lesson requests independent GPT and Claude drafts when configured.
5. Public-topic research queries Wikipedia and configured model web search. An optional Brave Search key adds general, Khan Academy, YouTube and public Chegg search results.
6. Available findings and drafts are synthesized into a visual lesson. Source links are retained. If models are unavailable, readable source excerpts become clearly labeled study notes.
7. Open a lesson for step-by-step drawing, speech playback and optional narrated video.

Search snippets are not independent verification. Paywalled answers are not accessed. Search queries are limited to a curated set of generic subject labels to avoid sending private lecture text to search engines. Topics outside this list need an expanded subject catalog.

## Deployment

Apply `db/001_course_platform.sql` followed by `db/002_chunked_courses.sql`. Configure Supabase Auth redirects for both the site root and `/courses.html`. Set the server variables in `docs/setup.md`. The optional `BRAVE_SEARCH_API_KEY` enables targeted public web search. Provider and search usage may incur charges.

A signed-in student viewing a course advances one job at a time. For processing after the browser closes, configure a trusted scheduler to call `POST /api/course?action=tick` with the worker secret as described in setup. Daily section limits can defer work until the next UTC day.

## Limits

Extraction handles text-bearing files. Scanned PDFs and image-only slides require OCR. The worker currently assembles the entire file in memory and downloads it again per extraction batch. Very large files need sufficient function memory and execution time. Test representative files in the hosting environment before relying on the 500 MiB ceiling. Storage quotas and total usage still apply.

## Validation

Run `npm test`. In a deployed staging environment, upload a file over 50 MiB, confirm all parts are private, verify a course progresses, inspect source links and play a visual lesson. Test an exhausted provider account and a second signed-in user. Verify scheduled processing separately.

## Guest workspaces

No account is required. The server issues a signed, HttpOnly browser cookie for a private workspace. It expires after 30 days. Clearing cookies, switching browsers or rotating the Supabase service key can make a guest workspace inaccessible. Existing account access remains optional in the library.

Apply `db/003_guest_workspaces.sql` after the earlier migrations. Guest uploads and tutor requests have daily IP and global limits to constrain storage and provider costs. Private tables remain restricted to the server role. Guest files cannot be recovered through email.
