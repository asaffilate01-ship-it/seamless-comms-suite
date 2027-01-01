# Omniqora Voice

A local, single-operator rehearsal service for a trusted portfolio workstation. Isolate each customer in a separate installation and OS account. Never expose the listener through a tunnel or use real customer data. This desk has no live carrier, calendar, order, payment, campaign or dispatch credentials.

## Start

Run Python 3.12 on a private machine. From this directory run python studio.py or open Start-Windows.cmd. Leave the terminal open. The default browser opens a random 127.0.0.1 port with a private session token. If needed, copy the complete local address printed in the terminal. Do not share that address. Stop with Ctrl+C.

The core uses the Python standard library. Use a current Chromium browser. FFmpeg with libopus on PATH is needed to convert media. In a source checkout, copy the authorised Voxentri bank folder here for audition audio. The private distribution already includes synthetic examples. Do not commit the bank or private folder.

## Try it

1. Choose MotoResQ. Ask “How long will you take?” then “Please call me back”. Try a time preference and claim the request. Close the simulation. Closing never calls anyone.
2. Choose UniPathway. Type “مجھے کال کریں”, then “Can I talk to a person?” and check the language changes. Choose MealDeck and check that the other desk's cases disappear.
3. Test the active business with a neutral enquiry, a human request, an appointment and an interruption. High-risk keywords move requests up the local queue. Keyword coverage is limited. Never use this for emergencies.
4. Under pronunciation review, choose the channel and recording. Listen to the complete clip. A fluent reviewer can enter their alias and the terminal code to record a decision. Select Needs revision to invalidate the current approval. Audio, transcript, speaker, business, locale, use and channel are bound to the decision. Previously exported copies must be withdrawn manually.
5. For an approved telephone greeting, set the matching starting language, choose the greeting under Receptionist preferences and save. Use Play saved greeting. An installed device voice may read replies, which can sound different from the recording. Adjust voice pace via delivery preferences. Local notification permission is optional and applies only while the desk is open. The visible review counts also work without notifications.
6. Export creates a local private proof plus metadata under private/exports. Telephone uses mono 8 kHz PCM, WhatsApp uses Ogg Opus, and marketing and education use mono 48 kHz WAV. These are audio assets for later integration. Review the suitability and rights for each destination. Pronunciation acceptance gives no permission to publish.

## Optional speech input

Use a pre-provisioned multilingual faster-whisper installation with NumPy and a trusted, complete local CTranslate2 model including tokenizer. Set OMNI_LOCAL_ASR to its absolute folder before launching with the same Python environment. For example in Windows Command Prompt use set "OMNI_LOCAL_ASR=C:\Models\multilingual" then python studio.py. The service requests local files only and has no remote transcription fallback. If the model is absent type instead.

On a headset, start the microphone explicitly. Two loud 64 ms frames interrupt audio. A pause of about 640 ms or a capture limit of under 15 seconds ends each utterance. The local recogniser works on finished utterances. This is not continuous partial transcription. Test the noise threshold, accuracy, dialects, Urdu transliteration and turnaround on the intended hardware. Text rules and optional acoustic hints cover English, Urdu, German, French, Arabic, Hindi and Spanish. Short and mixed-language phrases can be misclassified. Verify the displayed result before relying on it.

## Boundaries and verification

Existing Connect product names and MotoResQ FAQs are read from the repository. A tailored rehearsal never expands connector permissions, including receipt-only products. Unconfigured businesses get staff intake only. The portfolio operator can switch businesses. Local SQLite retains preferences, request type, language, team, time preference, status and decisions. The desk does not save raw caller audio or transcripts. Use Reset to clear the visible conversation. Protect and clear private data in line with your workstation policy.

The reviewer code is a local confirmation step visible to the operator. Independent authenticated review, audit retention, staff availability, consented contact details, live call control, integrations, device testing and language review remain production requirements. Only the review interface checks for playback completion. Automated tests use disposable synthetic fixtures.

Run python -m unittest -v from this directory. GitHub contains source only. No model weights are distributed.
