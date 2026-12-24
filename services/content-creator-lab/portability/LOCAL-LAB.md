# Local playback and record checks

From the Content Creator Lab directory use Node 24 and the lab's installed dependencies. This is an isolated development harness for original private drafts, one synthetic attempt per course edition and test database. Keep it on a trusted workstation. It listens on loopback only and accepts no package upload, enrollment or external network destination.

```sh
node portability/local-lab.mjs skillfinch foundation scorm2004
node portability/local-lab.mjs unipathway coding scorm12
node portability/local-lab.mjs traindirekt language scorm2004
```

Open the printed private address on the same machine. Move to the next slide, refresh and check the slide position. Work through the final slide in each session and confirm review. Save the synthetic xAPI log from the page header. Do not share the address. Stop the process with Ctrl+C.

The default database is temporary. For a restart test, set OQ_LAB_DB to a new private SQLite file outside the source tree and reuse that path for the second run. Keep separate files for different testers. The URL changes at each restart. A stale tab must refresh if another tab advances the same attempt. The server persists progress and the corresponding statement in one transaction. Comments and responses remain local to the handout. Closing the page can discard unsaved notes.

Run the following to exercise the three foundation courses with both SCORM versions. Tests use a disposable directory.

```sh
CHROME_PATH=/path/to/chromium node portability/lab-browser.mjs
```

The lab generates and opens a trusted single-SCO draft itself. It uses synchronous loopback commits to exercise the synchronous SCORM interface. It has no production identities, gradebook or external LRS. Do not use this server for remote hosting, vendor packages, official results or real learners. It does not test sequencing across multiple SCOs, certify compliance or establish supplier rights.
