OMNIQORA CUT  /  Desktop edition
Extract the entire ZIP into a writable folder on your own computer.
Install Python 3.12 from https://www.python.org/downloads/ if needed.
Windows x64 — double-click Start-Windows.cmd
macOS or Linux — open a terminal in the extracted folder and run sh start.sh
Linux needs Python venv support. First launch downloads free dependencies
from PyPI into .venv. Internet is required for setup and YouTube imports.
Leave the terminal open. If the browser does not open, use the local URL
printed there. Keep that session link private. Press Ctrl+C to quit.

Paste a single authorised YouTube link and click Download, or open a
trusted video file. Use only where downloading and editing are permitted.
No login, cookies or restricted-video support. For your own uploads,
YouTube Studio > Content > video menu > Download is another option.
For other lectures request an authorised copy from the creator.

Play or scrub, mark start and end, enter a title and click Add clip.
Alternatively enter a duration in minutes and click Split whole video.
Use chapters appears enabled for a link with chapter metadata.
Review, rename or remove rows, then click Export MP4 clips.
Example: 00:00 to 04:30 Introduction, 06:00 to 15:20 Demonstration.
A 65-minute lecture split every 10 minutes gives six full clips and
a final five-minute clip. Exports re-encode to H.264/AAC when audio exists.
Browser preview depends on codec support. Use typed times if needed.

Find projects under Omniqora Cut in your user home folder. Each project
keeps a full source copy. Each export creates a new Clips folder with
numbered videos and segments.json [start seconds, end seconds, title].
Allow disk space for both. Remove unwanted project copies manually.
Reloading loses the queue. Open a saved source again to recut it.
Long videos may take time. Keep the computer awake during processing.
If YouTube changes, delete only the extracted tool's .venv folder and
relaunch to refresh dependencies. Link downloads can fail.
Optional offline test after installation: run verify.py using the .venv
Python interpreter. It generates temporary video and uses localhost.
