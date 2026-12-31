# OmniQora operator companion

This Expo application provides a native, searchable directory on iOS and Android plus an on-demand read of aggregate education health. It uses the existing browser for authenticated work. It stores no credentials, tenant information or offline queue. The display player is separate.

Use Node 24 and npm ci in this directory. Run npm run export for JavaScript bundles, then npm run android or npm run ios with the corresponding device toolchain installed. The bundle identifiers in app.json are proposed values. Confirm ownership before signing. No store credentials are included.

Run node native/workspace/generate.mjs from the project root after changing the shared navigation. The --check option detects stale routes. Confirm successful and expired login handoffs, external browser return, offline retry, screen reader navigation, large fonts and tenant changes on physical devices before distributing the app.
