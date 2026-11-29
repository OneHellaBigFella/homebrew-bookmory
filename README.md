# homebrew-bookmory

Static analysis workspace for the Android app `net.tonysoft.bookmory`.

## Layout

- `apk/` – drop the app's APK file(s) here (`base.apk` plus any `split_*.apk`)
- `notes/` – analysis findings and write-ups

Analysis is static only: manifest, code, resources and endpoints. No requests are sent to the app's live servers.
