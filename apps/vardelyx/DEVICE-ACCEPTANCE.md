# Vardelyx patrol acceptance on physical devices

**Status — Unrun.** Use this sheet once per handset, browser and release. A simulated pass cannot sign off a device.

| Record | Value to enter |
|---|---|
| Build SHA, isolated origin and migration | |
| Test date, time zone, operator and independent reviewer | |
| Phone model, OS, browser version, managed profile and free storage | |
| Network, permissions and clock offset | |
| Result by case, redacted receipt IDs, observed delay and defect reference | |

## Prepare an isolated rehearsal

1. Use a dedicated test origin over trusted HTTPS, disposable PostgreSQL with pgcrypto, test Auth and PostgREST. Apply the project migrations and the Vardelyx patrol, integrity, control and timesheet migrations only to that disposable environment. Block access to production. Build with test public settings only. Use an authorised empty test area, a test device and made-up identities. No real staff rota, customer site or real patrol. If real sensors would disclose a sensitive location, stop and use the simulator.
2. Use separate browser profiles for a tenant A agent, two admins, a viewer and a tenant B owner. Give each tenant an active test entitlement. Activate a standard site and schedule the agent for an active shift with a synthetic eligibility reference. Register surveyed GPS, QR and NFC points, plus dedicated disposable points for single-use tests. Prearrange a recovery contact. Keep only redacted test IDs and outcomes. Never record codes, keys, tokens, passwords or precise coordinates in the test log.
3. Exercise Android Chrome with NFC and camera, and iPhone Safari with camera and location. Include the intended managed browser and installed mode if applicable. Where Web NFC is unavailable, require a clear refusal with no proof created. A site requiring NFC cannot pass on that combination. Check both Wi-Fi and mobile data, indoors and outdoors. Keep automatic time enabled except on an isolated clock-drift test device.
4. Confirm the isolated database is empty of prior test receipts. On the phone choose **My shift → Register this browser**. A different administrator compares the full device and officer IDs in **Patrol log** before approval. Refresh and clock in online. Confirm location sharing is off. Start each case with a known queue count.

## Run and record

| ID | Action | Required observation |
|---|---|---|
| D01 | Attempt capture before approval, self-approval, viewer access and access from tenant B. | No signed submission, foreign device, queue, receipt, decision or restricted assignment is available. Only the correct independent approver succeeds. |
| D02 | Use each supported method online. Deny and re-grant camera and precise location, cancel scanning and present a wrong tag. | Only valid fresh samples within the perimeter including uncertainty match. Denial and cancellation stop sensors. Wrong codes are refused locally or produce a rejection. No silent GPS fallback. |
| D03 | With the shift loaded, enable aeroplane mode and turn off Wi-Fi. Wait through two 15-second refresh cycles. Make the first QR scan of this session offline, then NFC and GPS at separate points. | Only the last known shift is offered. Each committed scan increments pending once. No live update or supervisor receipt appears. Attendance, welfare, incident submission and sharing stay online-only. |
| D04 | Reconnect in the foreground. Compare IDs, officer, method, exact sample and receipt times and count with the test log. | The queue drains. Offline scans wait for independent review. Each valid request has one server receipt. No historical fix replaces current location. Review requires a reason, cannot be repeated and never creates a fresh observation. |
| D05 | Drop a test response after the server commits. Reopen a second tab, retry and reconnect repeatedly. Scan the same point again within three seconds. | Retries converge on one receipt and at most one field event. A second request for a near-identical scan is rejected. A refusal never looks like a match. |
| D06 | With a committed scan pending, force-stop the browser, restart the phone and open it offline. Reconnect, sign in first as another account and then as the original officer in the original workspace and profile. | No unauthenticated offline access. The other account sees no pending evidence. The original queue recovers after sign-in. A cleared or evicted browser profile is a data-loss incident. |
| D07 | Leave a scan pending. Close attendance from another authorised session. Reconnect and then try samples outside attendance and with a future or stale clock. | A valid pre-close scan is review-only. Post-close, pre-approval, pre-clock-in and out-of-window samples never match. No backdated attendance or welfare event appears. |
| D08 | On a disposable point select **Switch to single-use**. Present its retired static tag, then one fresh code, a copy and an expired code. Test a scan captured during validity but delivered late. | The static code fails. The first valid use consumes the pass, copies and out-of-window samples fail. The signed delayed use can only enter review. Allow more than three seconds between distinct tests. |
| D09 | Disable a point while offline. In separate runs suspend the test entitlement, demote the officer and revoke a test device with a pending scan. | Disabled points cannot match. Access loss blocks submission or visibility. Revocation stops further uploads from the device. No evidence crosses accounts. Preserve held data for escalation. Use a fresh approved browser for the next run. |
| D10 | Use a disposable low-storage profile to interrupt a write. In the synthetic browser harness run the corrupted-ciphertext test. | Failed writes give no success. Unreadable records stay held with an identifier. No plaintext fallback, automatic purge or conversion to a manual match. |
| D11 | Using synthetic location input only, start optional sharing, background the page, lock the phone, return and lose the network. | No new hidden-page fixes or queued location trail. Sharing stops on background or disconnect and needs explicit restart. Confirm camera indicators turn off on cancel and page hide. |
| D12 | Check keyboard focus, screen reader announcements, 200% text, portrait and landscape. Open protected Records links and repeat a facilities job with recurrence. | Controls stay reachable, pending and rejected states are distinguishable, links still require authorisation and one successor is created. |

## Decision and recovery

- Record pass, fail, blocked or unsupported for every row. Reconcile totals before closing the test. Capture any missed scan reference through the test escalation channel. A manual report must remain operator-reported.
- Stop the rehearsal for any cross-tenant disclosure, missing committed scan, false match, silent discard, duplicate accepted event or unexpected location transmission. Preserve the affected profile and redacted identifiers. Do not clear storage, reinstall, re-enrol or change keys as a first response.
- For a pending record, restore the same origin, profile, user and workspace, then use **Retry sync**. Reconcile server receipts first. A revoked key cannot submit outstanding evidence. A corrupt or inaccessible record needs an incident and independent reconciliation. Never bypass verification or resurrect a key.
- After reconciliation, revoke test devices, sign out, remove test profiles and destroy disposable data under the agreed test retention procedure. Do not alter hosted tenants. Record defects and repeat failed cases. Independent reviewer, date, supported combinations and release decision remain blank until the test is witnessed.

## Additional native and control-room cases

| ID | Test in an authorised non-production organisation | Acceptance |
|---|---|---|
| D13 | On a Play-distributed test build verify the package, build, certificate digest, licence and strong verdict. Repeat on a debug build and without service access. | Only the authorised build with a valid server verdict gets a fresh verification time. A debug installation never presents itself as attested. |
| D14 | On a signed physical iPhone register an App Attest key and repeat with a new challenge. Test development and unsupported devices separately. | A production registration and higher-counter assertions succeed. Invalid or stale assertions fail. A missing entitlement or network error cannot add a verification. |
| D15 | Check a receipt before and after a native verification, then outside the 12-hour window. Repeat with a revoked device and a second tenant. | Only within-window receipts reference the appropriate native check. Revocation and tenant isolation still apply. |
| D16 | Compare the supervisor’s six control-room counters with the authorised test tenant. Transfer a job, enter two GBP rates, offer a handover and acknowledge as the named recipient. | Counts reconcile after refresh. Other tenants see no records, officers cannot read rates and no invoice, model request or external message is sent. |


## Shift review extension

| ID | Action | Required observation |
|---|---|---|
| D17 | Use the test administrator to check connections in Records, then page back and forward through more than 1,000 synthetic welfare events. Repeat with a disconnected backend. | Current attendance survives log growth. Page boundaries have no duplicate IDs. A failed connection cannot show a fresh success or trigger location or tag access. |
| D18 | Complete a synthetic one-hour shift. Set £15.25 labour and £24 client rates. Submit a ten-minute break. Try approval as the author, return as an independent administrator, resubmit on a new revision, then approve as the independent reviewer. | Self-approval fails. The earlier decision persists. The approved figures are £12.71 and £20.00. Officer, viewer and foreign tenant have no finance access. |
| D19 | Prepare a payroll batch simultaneously from two sessions, refresh after response loss and prepare billing separately. Open history on the web and download both files twice. | One reservation per stream. Reprints have identical sheet IDs. Payroll has no client price and billing has no officer ID. A revoked administrator cannot download a fresh copy. No external transmission or payment occurs. |
