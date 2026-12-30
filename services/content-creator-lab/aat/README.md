# Private AAT unit preparation

Use Node 24 from services/content-creator-lab with its existing dependencies. Keep the institution-approved source, generated material and personal data outside Git and web roots. The generator runs without network access. A catalogue is a candidate inventory only.

    node aat/build.mjs /private/source.json /private/new-directory
    node aat/test.mjs /private/new-directory
    node aat/stage.mjs /private/new-directory skillfinch AAT-R2-9-U3 TRUSTED_CATALOGUE_SHA256

The private source holds routes, paths with per-outcome reference arrays and an indexed units array. Each unit supplies topics, recall pairs, tip, rule, numbered practice labs, assignment, misconception, a separate examCase with steps and private bank pairs. Use the controlled source edition supplied to curriculum reviewers. Each unit produces six slides per 90-minute slot. The review queue holds reference candidates and content fingerprints. Repeated activities, technical editions, keys, slide accessibility and lesson depth need independent review. Never use an automatically generated classroom exercise as a certification result.

The last command validates a single exact package by default. The operator needs an independently trusted digest from the release owner. The optional --save-draft switch requires the institution's approved OMNIQORA_ORIGIN and an existing staff MFA session via OMNIQORA_STAFF_JWT, both supplied by a protected runner. Only use this switch for an authorised first save. It never invokes approval or delivery. A timeout or revision conflict needs reconciliation before retry. Different releases need different edition identifiers. Retain all existing author, moderator, evidence, tenancy and local acceptance checks in education/service and portability/review.

Keep review.zip private. Only its four learner archives are learner candidates. QTI contains scorer keys. Local package comparisons in the three LMS inboxes check the exact SCORM bytes for a particular edition. Do not regenerate compressed files without updating and retesting the independently reviewed digests. The tests pass a simulated identity and synthetic acknowledgements to the existing service. They provide no deployed evidence.
