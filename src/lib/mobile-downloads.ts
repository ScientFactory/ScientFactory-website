// FILE: mobile-downloads.ts
// Purpose: The phone app downloads offered on /mobile/.
// Layer: Marketing data

/** Android APK, hosted in the scient-downloads R2 bucket. A new build needs a new versioned path. */
export const ANDROID_APK = {
  version: "1.0.0",
  url: "https://downloads.scientfactory.com/scient-mobile/android-preview/1.0.0-1/Scient-Preview-1.0.0.apk",
} as const;
