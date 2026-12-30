# Microsoft private review
Use Node 24 with the Content Creator Lab dependencies. Keep the supplied edition outside the repository. The importer accepts only the externally generated review edition with the pinned catalogue digest. Its portable packages were produced with the private interoperability kit's exporter. Re-exporting with a different launch implementation requires fresh verification and new pins.

    node microsoft/stage.mjs /private/review skillfinch AZ-900
    node microsoft/test.mjs /private/review

The first command validates one edition. The second uses the service with test identities, simulated storage and simulated staging receipts for 204 drafts. No approval or learner publication is performed. For an authorised private first save only, use the dedicated approved Omniqora origin and a short-lived, MFA-authenticated staff session through the approved environment, then append --save-draft. Reconcile the stored revision before retrying. Never put credentials in arguments or logs.

modulesForReview translates a verified projection to the module representation for the separate education-link worker. Run only after the authorised review workflow. Never send that representation to the v1 classes RPC. Real delivery, authenticated staff roles, tenant bindings, institutional decisions, licensing and publishing remain subject to the established controls. Local test fixtures are not releases.
