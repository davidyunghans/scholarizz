# Server course platform setup

The existing chat and browser queue continue to work. The server library is opt-in and requires a Supabase project, AI provider credentials, and a scheduler. No infrastructure has been provisioned by this code.

## 1. Database and storage

Run `db/001_course_platform.sql` and `db/002_chunked_courses.sql`, then `db/003_guest_workspaces.sql` in order in the Supabase SQL editor as the project owner. It creates private tables, restricted worker functions, and the `scholarizz-private` bucket. Confirm the bucket is private and its size limit and the project-wide file limit permit the desired uploads. If a bucket with this name already exists, inspect its settings because the migration does not replace them.

Configure email authentication and allow the deployed site root and `/courses.html` redirect URLs in Supabase Auth. Use the project’s public anon key in the server configuration. Never expose the service role key to a browser.

## 2. Server environment

Set these in the deployment environment.

| Variable | Purpose |
|---|---|
| SUPABASE_URL | HTTPS project URL |
| SUPABASE_ANON_KEY | Public project anon key |
| SUPABASE_SERVICE_ROLE_KEY | Server-only privileged key |
| COURSE_WORKER_SECRET | Long random bearer secret for the worker endpoint |
| SCHOLARIZZ_REQUIRE_AUTH | Set to true to protect tutor and narration requests |
| COURSE_DAILY_REQUESTS | Optional authenticated interactive request limit, default 100 |
| COURSE_DAILY_SECTIONS | Optional per-user daily lesson reservations, default 20 |
| COURSE_MAX_SECTIONS | Optional maximum sections per course, default 200 |
| OPENAI_API_KEY / ANTHROPIC_API_KEY | At least one configured provider |

Deploy using Node 22 and install npm dependencies. The service role can bypass RLS, so server-side ownership checks are essential. Do not commit secrets.

## 3. Schedule the worker

Configure a trusted external scheduler to POST to `/api/course?action=tick` with `Authorization: Bearer <COURSE_WORKER_SECRET>`. Run it regularly, for example once per minute. Each invocation claims one job. Multiple invocations can run concurrently, subject to provider limits. A Vercel cron can also call the GET endpoint when its authorization secret is configured to match. Choose a schedule supported by your hosting plan.

The worker lease is six minutes. Failed jobs retry with backoff up to four attempts. A failed course can be resumed from the library. Course processing does not depend on the browser after upload and enqueue finish. Without a scheduler, a signed-in student viewing the course advances jobs. Processing stops when the page closes.

## 4. Validate in staging

1. Sign in at `/courses.html` and upload a 150-page lecture.
2. Confirm the private object exists and jobs advance after closing the tab.
3. Pause and resume, then open a completed visual lesson.
4. Test another account against the course ID and confirm it cannot access it.
5. Interrupt a worker and verify lease recovery and duplicate suppression.
6. Check provider billing, storage usage and worker logs.

## Limits

Uploads use signed private 20 MiB objects for logical files up to 500 MiB. Interrupted uploads currently restart. See [large course funnel](large-course-funnel.md). Server extraction currently retains text and location labels. Scanned pages and images need an OCR/vision integration. Each extraction batch currently downloads the original again, so large files can be expensive. Worker execution time and memory limits depend on the hosting plan. The SQL migration and live infrastructure require staging verification.

Daily section reservations are idempotent per job and defer excess work until the next UTC day. They limit lesson count, not actual provider dollars. Retries can still incur extra provider charges.
