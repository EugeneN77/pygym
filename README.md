# Bulk Compress

Android app (8.0+) that shrinks many images at once. Works fully offline.

1. **Access:** asks for photo access on first open. Without full access the app cannot be used
   ("selected photos only" on Android 14+ is not enough).
2. **Select:** pick any number of images from the gallery.
3. **Options:** see the average file size and dimensions, then choose 100/75/50/25% or a custom
   maximum size, plus quality. The estimate comes from really compressing up to three of the images.
4. **Compress:** copies go to `Pictures/Compressed`. Originals are never changed.

## Behaviour to know about

- Output is JPEG, or WebP for images with transparency. GIFs are not listed.
- Rotation is applied, and capture date and camera details are kept. GPS location is removed.
- An image is skipped if its compressed copy would not be smaller.
- Copies in `Pictures/Compressed` are not listed in the app, so they are not compressed twice.
- Compression runs while the app is open. Android may stop it if the app is left in the background.

## Build

Needs JDK 17+ and the Android SDK (platform 36).

    ./gradlew assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
    ./gradlew testDebugUnitTest

## Google Play

Play only allows `READ_MEDIA_IMAGES` for apps that need broad photo access, and asks for a
declaration explaining why.
