# Flutter Android application

Run `./scripts/create-mobile.sh` from the repository root to generate the Flutter
Android project in this directory. The script refuses to overwrite an existing
`pubspec.yaml`.

Planned architecture:
- Riverpod for state management
- go_router for navigation
- Drift + SQLite for offline-first persistence
- Dio for API communication
- Secure storage for credentials
- MapLibre for maps

The mobile app must not store voter political opinions or create individual
political profiles. Field records should be limited to authorised operational data.
