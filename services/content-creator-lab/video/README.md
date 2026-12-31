# Video studio and AI workshops

The signed-in Content Creator Lab serves all ten institutions through their existing grants and delivery services. Nothing here provisions a receiver, enables a public catalogue or issues a vendor certificate.

## Teaching workflow

1. Select one institution, open **Video studio and AI labs** and confirm the rights reference. Use original or authorised sources with no student data. Choose one HTTPS YouTube URL at a time or import multiple VTT, SRT or processed JSON tracks. Do not treat OCR or automatic captions as verified speech.
2. Enter the qualification, version, official reference, class length and distinct outcome summaries. Put a stable syllabus ID on each line if available. For authorised PDF or DOCX outlines use the existing curriculum/intake.py extractor and review the resulting list before pasting. Limit each block to 120 outcomes, 12 distinct source labels, 100,000 cues total, 50,000 per source and 4 MB per imported file.
3. Compare evidence. The best matching 30-second window per track is ranked by distinct words, with a minimum half-term match after common-word filtering. A displayed extract is one candidate cue. Use exact search to inspect other occurrences. Numerical and negation flags suggest checks, not confirmed errors. No match means a reviewer needs to investigate. Compare the actual demonstration with the official guide. Record how you resolved each difference and which techniques helped explain the outcome.
4. Use a supported browser’s on-device LanguageModel to draft a lesson or enter original explanations, cases and questions. Review for source copying, misread numbers, inaccessible wording, incorrect answers and prompt injection. Local drafting requires an available browser model and may require a browser-managed model download. Default device languages are English and German. The English pilot and manual scaffold prompts need localisation for other delivery languages.
5. Save the **private evidence report** before switching institutions. It contains evidence snippets, decisions and tutor answers. To reopen it, select the same institution and exact normalised tracks with the same labels, rights and order. Restore the report before editing. The report is not authorisation. Save the editable staff draft separately once you open it in the editor. Use existing revisions for comparisons and independent review. Source notes are in the first slide’s private notes. Never give either staff file to students.
6. Choose **Interactive course** for a learner HTML handout, or use SCORM. The three AI experiments run locally, including offline, without executing arbitrary code. Experiment notes must be saved before closing. The private study desk also renders them under Handout and coursework. Text-only receivers retain written exercises. Ungraded practice does not change an official grade. Check each learner export separately before distributing it.

## Operator configuration

Use Node 24 and the existing Compass configuration. No new account or default network grant. The video API shares the studio administrator, verified TOTP, AAL2 and institution checks.

- Set OQ_VIDEO_DB to a new absolute SQLite path in a protected persistent folder for single-process storage. The service requires an owner-only regular file, limits each staff member to 100 tracks per institution and rejects duplicate saves by content identity. Without it use the file workflow. A staff member must choose Store privately. Search, reselect or delete only their own tracks. Define retention, encrypted storage and backup deletion before using it. Removing a row does not recall exports or erase backups.
- Set OQ_CAPTIONS_ENABLED=1 only on an approved worker with Python 3 and a reviewed yt-dlp executable on PATH. Use a restricted account, bounded disk, outbound filtering and service rate limits. No browser cookies, arbitrary download URLs or paid providers. Only a single canonical video and selected language are passed to the captions command. Captions depend on network, permission and availability. One fetch per process at a time. Missing captions require a permitted local source. Keep TLS verification on.
- For local video use a restricted workstation with ffmpeg, ffprobe, Tesseract and optionally faster-whisper with a pre-installed model. The CLI handles trusted local media, not remote upload endpoints. It uses five-minute speech segments with absolute timestamps and sampled still OCR. A frame sample misses intervening events. Review the audio and screen before relying on it. For long recordings split large outputs before import. Set the shell umask before redirecting staff data.

```sh
umask 077
python3 video/intake.py --authorised --lang en 'https://youtu.be/VIDEO_ID_HERE' > lecture.vtt
python3 video/intake.py --authorised --model /private/model --ocr-every 30 /private/lecture.mp4 > evidence.json
EDU_VIDEO_REPORT=/private/review.json node delivery/education-mcp.mjs skillfinch
```

The optional read-only MCP tool review_video_coverage exposes outcome numbers, timestamp positions, gaps and decision status for one operator-selected institution. It omits transcript text, model instructions, answers, names and paths. It does not authorise release.

## Distribution and recovery

Use the existing reviewed Studio route and dedicated local inbox. Never send the staff archive through a learner receiver. For a private teaching run set plan to video and retain the assigned run’s exchange course UUID and revision. Place its staff draft at EDU_VIDEO_DIR/<run UUID>.json with mode 0600 in the institution’s protected directory. The signed-in browser cannot select a filesystem path. This option requires release mode. The existing binding pins the course to the registration. The approved learner projection, independent reviewer, receipt, roster and current approval evidence must agree. Create a new run for changed content. A valid file alone cannot authorise teaching.

Stop the caption option to stop new URL requests. Back up the private database before replacing a service. Keep the prior service and data together. Do not remove approval gates or fall back to a different template for an active registration.

## Verification

Run from services/content-creator-lab with dependencies installed. Set CHROME_PATH if needed.

```sh
npm test
npm run test:video
npm run test:video-storage
npm run test:storage
npm run test:browser
npm run test:delivery
npm run test:interoperability
```

The synthetic tests cover Studio, browser interactions and local PostgreSQL receivers. They do not establish live provisioning, source accuracy, real vendor exam alignment or external model availability.

## Course factory and publication editions

Open Video studio and AI labs in the signed-in institution. The same staff permissions apply to discovery, captions, library and file generation. All new output remains a draft.

1. Enter the permission reference and confirm rights. Under Course factory paste individual links or discover a page from a YouTube playlist, @handle or channel ID. Discovery requests up to 50 IDs at a time (pages 1–50) on the enabled yt-dlp worker. A watch link with a list parameter expands the list only in the collection field. The browser queue holds up to 500 lines and clears on reload or institution change. Keep a private copy. A request processes at most the remaining space in the 12-track selection, sequentially. Save successful tracks and move failed URLs down before continuing.
2. For local recordings use the batch command below. Select the generated track files together in the studio. Keep the staff index separately. Name batches uniquely when combining sets. The output directory must be new. A partial failure exits with status 1 and leaves successful tracks intact. Speech and OCR require the local dependencies above.
3. Save tracks privately, find recordings and record teaching techniques and timestamps in private notes. Notes are searchable by the original staff member, have a 2,000-character limit, and are deleted with their track. The same database automatically adds the notes table and cleanup trigger on startup. Back up first. English and German keyword hints are prompts for inspection only.
4. Map outcomes and review evidence. Batch drafting processes reviewed outcomes with no lesson or manual writing. It stops on the first model error and retains earlier results in the page. Save a private report before changing tracks. Compare a prior report for the same course title and institution after adding new sources. A comparison is advisory and never restores approval.
5. Open the draft in the editor. Preview every learner-facing field, particularly model-generated answers. In Teaching materials select the learner ZIP for the EPUB, HTML player, workbook, practice paper, learner JSON and every learner deck. The private tutor ZIP contains the master, audit, slide timings, tutor guide, keys and staff decks. Store this separately. The EPUB follows the course language for metadata with English section headings. Review rendering and accessibility before publication.
6. The shared edition ID fingerprints the learner content, school, language and class length. Check file hashes within each manifest separately. Tutor-only changes can retain the same learner ID. Hashes are not signatures. Export up to 96 MB of input files per ZIP. Split large courses into modules. Use the existing independent review, revision, withdrawal and private receiver processes. Downloading does not send a course anywhere.
7. In an AI experiment choose a prediction before running it to see a practice mark and the computed result. Append it to notes if useful. These checks are visible locally and cannot certify a learner.

```sh
python3 video/batch.py --authorised --output /private/new-batch --model /private/model --ocr-every 30 /private/one.mp4 /private/two.mp4
```

Verification uses synthetic recordings, mocked collection and caption responses, temporary SQLite, local Chromium and nested archive checks. It does not establish provider access, independent academic approval, external publisher acceptance or a live LMS connection.

## Cut workstation

Sign in to Omniqora with MFA, select a school and open **Video studio and AI labs → Omniqora Cut**. Confirm the displayed school key. Use separate protected Windows profiles per institution. The local key catches plan mismatches but grants no rights. Keep staff material out of learner exports.

### Windows x64 offline kit

The authenticated `POST /cut-windows` accepts only the selected `org` after the same identity, MFA and grant checks as the editor. For an approved rollout, mount the original **Omniqora-Cut-Windows-x64.zip** read-only outside the repository and web root. Set `OQ_CUT_WINDOWS_ZIP` to its absolute file path on the Studio service. Never use an extracted folder, a used workstation, public URL or browser-supplied path. No installer, project, credential or evidence belongs in Git. No database changes are needed.

The handler checks the byte count and SHA-256 pinned in `web/cut.js` before sending a private attachment. Concurrent transfers share one verified 86 MiB buffer. Allow memory for that buffer and an HTTP response of 90,142,760 bytes through any proxy. A missing or mismatched file returns 503 without a filesystem path. Unset the variable and restart the service to disable new downloads. For a future release, inspect every ZIP entry and retest before updating the pin. Never regenerate it from an operator-supplied file at runtime.

On HTTPS or localhost, staff can also verify an existing ZIP in their browser without uploading it. Extract all files, install full Python 3.12 x64, open START-HERE.html, run Run-Checks.cmd and launch Start-Here.cmd. Press Enter for the synthetic rehearsal. Complete checks/Windows-checklist.html on each physical PC, including touch and stereo output. For authorised recordings, restart with the selected school key. Use only trusted local files without learner or client data. The default launcher disables remote downloads.

### Regression checks

From the lab folder, use Node 24 and installed service dependencies with Playwright Chromium. Run `node --test hosted.test.js` and `npm run test:video` with no kit for the unavailable state. Repeat with `OQ_TEST_CUT_WINDOWS_ZIP` set to the absolute original ZIP path to exercise the real transfer, downloaded hash and offline copy check. Set `CHROME_PATH` if using a locally installed Chromium. Tests use synthetic identities on loopback. They cannot certify Windows hardware, live accounts or hosting.

### Source and chapter plans

The separate authenticated `POST /cut-workstation` still serves a fixed source archive with no media or user files. Deploy video/cut and the two Python intake scripts alongside hosted.js. Do not run the Python editor on the public web server. Review workstation dependencies before installation.

Import authorised evidence and choose a track. Chapter proposals compare frequent terms in two-minute windows. Shared phrases count identical normalised cues of at least 16 characters. This is a review aid. Names and suggested titles may contain private words. Edit them before saving. The private oq-cut-1 plan carries the school key, final cue time and proposed start times and titles, without raw tracks. Check that the recording matches. Import in the local editor, adjust boundaries, then export or sample images. The final boundary comes from the recording. The workstation cannot grant school permissions. Only import permitted evidence through the normal picker. See Study-guide.txt. Local media must be shorter than 24 hours, while evidence size and cue limits still apply.

Run python3 video/cut/verify.py with the workstation dependencies plus npm run test:video. Keep machine transcripts, frames and staff answers out of learner exports.
