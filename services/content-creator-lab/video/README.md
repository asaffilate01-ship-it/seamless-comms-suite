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
