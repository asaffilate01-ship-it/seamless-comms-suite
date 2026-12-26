# Academic workspace release candidate

This change connects the existing academic desks to the institution-local delivery service. It does not publish a programme, create identity grants, send email, initiate payments or perform an external referral.

## Review locally

Use Node 24 in services/content-creator-lab with the locked dependencies installed.

```sh
npm test
npm run test:storage
node delivery/role-browser.mjs
node delivery/journey-browser.mjs
npm run test:staff-browser
```

Firefox and WebKit are required for the browser tests. FIREFOX_PATH and WEBKIT_PATH can point at installed Playwright binaries. Tests simulate identity, registrations and approvals. Run the journey with original fictitious records only.

## Release sequence

1. Review the central service before the receiving apps. Use an isolated backup including SQLite WAL and confirm recovery. These changes use existing JSON state and audit tables. No hosted schema migration is included.
2. Verify preflight, course identity, staff expiry, independent approval and assigned learner access for the exact tenant and edition. Check the local register after withdrawal. A responding receiver is insufficient evidence.
3. Test SkillFinch privately, then UniPathway and TrainDirekt. Repeat for each specialist destination with its own matching roster. DispatchDeck and Aviation share a client build and require different institution bindings. Never infer the destination from the browser.
4. Deploy the four matching client assets together per receiver. Change the service first for new actions. Recheck a rejected write, an interrupted retry, session expiry, two centres, two users with the same role, and denial after removal. Use a private test cohort before learner release.
5. If acceptance fails, close access to the affected workflow, reconcile writes and restore the previous client assets. Keep the compatible service and audit records until new progression, message and specialist data have been reviewed. Older code does not recognise new case kinds. Do not point it at populated files without testing a compatible forward correction.

## Workflow boundaries

- The inbox is registration-specific. Authorised participants can reply and acknowledge new messages while a run is open. Existing messages without IDs remain readable. The existing 100-message limit remains. No push or external email transport is attached.
- Support requests are learner initiated. A registrar records the next stage with a new evidence reference. A learner can withdraw and the normal case view hides prior evidence. The restricted audit remains. Store no identity documents, medical details, financial data or visa material in free text. An outcome record does not imply success.
- The evidence panel derives options from server rules. Specialist records only request and verify evidence references. They never enable a guardian, assign a tutor, transfer credit, create an award or place a trade.
- A finance user enters an amount such as 120.50 or 120,50 without group separators. The request stores 12050 minor units. The service verifies references, route and amount. Reconcile funding independently.
- Author tools map outcomes and check required fields. Draft activity insertion is explicit. Optional device AI takes lesson title, outcomes, selected format and example only. The fallback uses a local template. Neither can approve or publish.
- Room checks are transient. Device enumeration may be limited by browser permissions. Test sound, camera framing, touch, captions, disconnection, register recovery and sign-out on the actual classroom equipment. A tick cannot certify hardware.

## Local agent integration

Launch one process for one institution using a trusted local MCP client. Use the service directory as the working directory.

```sh
node delivery/education-mcp.mjs skillfinch
```

The stdio server supports the 2025-06-18 protocol and only lists pilot programmes or reports bundled curriculum counts. The optional EDU_REVIEW_SNAPSHOT environment variable selects an operator-provided private preflight file. It enables a summary of blocking issues and mapping counts for the selected institution. Omit this variable for general catalogue checks. No tool accepts a file path, tenant override, query, credentials or write command. The connection does not trigger a model request. Do not use stale reports to authorise access.

## Outstanding acceptance

Production hosting, recovery, signed provider callbacks, hosted RLS and storage checks, native builds, installed PWA and physical device checks, human approval, verified funding and provider agreements remain separate. Keep external services disabled until independently verified.
