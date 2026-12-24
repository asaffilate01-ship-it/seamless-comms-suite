# Staff case files

This draft is off until staff, infrastructure and mailboxes are commissioned. No existing mailbox or learner is provisioned by this change. School and centre identifiers in this document are examples of configuration keys, not live data.

Deploy the education-cases function with JWT verification. The institution verifies the current user and second factor with its own auth server on every call. The function sends signed actions to the isolated case service. No Supabase tokens, service-role keys or mailbox passwords go to the case browser. Assign a functional team mailbox only. All staff in that specific team share its entire archive. Use different deployments for separate permissions, centres or sensitive teams.

For each brand below set CASES_<BRAND>_ORIGIN to the reviewed HTTPS case service origin, CASES_<BRAND>_CENTRE to the exact service centre and CASES_<BRAND>_KEY to the unique staff signing key. Uppercase the brand in settings. The same user UUID and role must be configured in the service roster and in trusted app_metadata.education_cases[brand] with fields centre and role. Do not use editable user metadata. Valid roles are agent, manager, sender and audit. Revoke in both places when staff leave. Enable only with institution approval and a tested dedicated service. No outbound queue until both send switches are enabled.

Brand keys — omniqora

Review case records against the actual source before using their references. There is no automatic grant based on a record match. Check isolation across centres, unauthorised and downgraded users, session expiry, audit-only mode and repeat submissions before activation. Roll back by removing grants, disabling delivery and unsetting the origin after retaining audit evidence. Never delete the archive to roll back.
