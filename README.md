# Scholarizz

An interactive homework tutoring website with visual guides, spoken explanations, voice questions, and follow-ups.

## Run locally

Requires Node.js 22 or newer.

1. Copy `.env.example` to `.env`.
2. Add an OpenAI or Anthropic API key. Both are optional for the built-in linear equation example.
3. Run `npm start` and open http://localhost:3000.

Provider requests run on the server. The tutor requests web search from the selected provider, which must have web search access enabled. API usage may incur charges. Model names can be changed in .env.

Speech playback uses the browser Speech Synthesis API. Voice input requires browser support and microphone permission. Listening can be stopped or interrupted with Ask follow-up. Lesson history lasts for the current page session.

## Deployment

This is a local prototype. Before public deployment, add authentication, rate limiting, moderation and age-appropriate privacy protections, secure secret management, and production hosting with HTTPS. Provider search availability and model identifiers depend on your account.

## Vercel

Import the repository into Vercel and deploy with the default settings. The public directory serves the website and the api directory provides serverless endpoints. Add OPENAI_API_KEY and/or ANTHROPIC_API_KEY in the Vercel project environment variables, then redeploy. Simple arithmetic works without a key.

## Narrated lesson videos

Open a visual guide beneath a tutor answer and select **Make narrated video**. Scholarizz generates speech using the server's OpenAI API key and records an animated whiteboard lesson in the browser. Rendering runs in real time. The resulting video can be played or downloaded. Video export requires a browser supporting MediaRecorder and canvas capture, such as Chrome. Narration requests incur API usage charges.

## Source comparison

When both provider keys are configured, Scholarizz requests independent GPT and Claude drafts with web search, then asks the preferred provider to synthesize them. Search prompts prioritize relevant public educational pages, including Khan Academy and publicly accessible Chegg material. Links shown come from provider search citations. If a provider fails, the available draft is used. If synthesis fails, the preferred available draft is shown with a notice. Simple math can be calculated locally when providers are unavailable.

Comparison may use three model requests per question plus web search charges. Search coverage depends on provider access and public page availability.

## Course material uploads

Attach PDF, PPTX, DOCX, TXT, or Markdown files using **Files** or drag them into the composer. Up to three files, 50 MB each and 100 MB total, can be attached. Large files are split into selectable text sections in the browser. Office slide text and speaker notes are extracted locally. PDF documents are sent to the configured AI providers for analysis. Uploaded content is shared with the selected comparison providers when you submit. Remove a file with its × button.

Ask for a study guide, a specific slide explanation, worked problems, or practice questions. Text extraction supports up to 5 million characters per file. Select a section on the file chip to study it. Large PDFs use the PDF.js reader loaded from jsDelivr and retain text only. Scanned PDFs need OCR first. Scanned PDFs and diagrams depend on provider document support. Office images and charts are not extracted. Learning links include retrieved citations and clearly labeled YouTube and Khan Academy searches.

## Research worker

The tutor drafts a lesson, identifies up to eight general learning topics, and runs a separate web-search worker for each topic in parallel. Each worker uses a configured provider's search tool and can try the other provider if search fails. Retrieved citation URLs are checked against the provider's search metadata. The synthesis pass uses supported teaching-point summaries and reports topics with missing evidence in the expandable **Research by topic** panel.

Search summaries are model-generated and citation matching does not independently prove a claim. Search and synthesis can fail or return incomplete coverage. Long documents use the selected file section. The worker receives topic labels rather than the full uploaded files. Multiple search requests and synthesis may incur additional provider charges.

## Private study queue

Use **Queue** to enqueue lectures up to 200 MB each. The browser extracts text, splits it into approximately 12,000-character sections, and processes sections sequentially. Pause, resume, remove, or browse completed guides. IndexedDB stores the original file until extraction and then stores section text and generated guides locally. Processing resumes when Scholarizz is reopened in the same browser. Keep the tab open for processing; this is not a server-side background worker. Browser storage quotas apply. PDF text extraction uses PDF.js from jsDelivr. Scanned PDFs require OCR first, and Office images are not extracted.

Each section sends its text to configured AI providers and runs research requests, which can incur API charges. Removing a queue item removes its local stored data. Browser data clearing also removes the queue.

## Modular course platform

The server-side course library is available at `/courses.html` after configuring Supabase and a worker scheduler. Follow [setup](docs/setup.md) and the [15-part engineering guide](docs/README.md). Run `npm test` for local unit tests. The existing browser queue remains available as a fallback. The server platform is not active until its migration, secrets and scheduler are configured.

## Large uploads and research

Chat attachments now enter the private course queue. Files up to 500 MiB are split into 20 MiB storage objects. See [the funnel and deployment guide](docs/large-course-funnel.md) for migration, configuration, research sources and limits.
