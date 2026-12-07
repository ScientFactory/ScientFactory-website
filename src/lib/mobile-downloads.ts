// FILE: mobile-downloads.ts
// Purpose: The phone app downloads offered on /mobile/.
// Layer: Marketing data

/** Android APK, hosted in the scient-downloads R2 bucket. A new build needs a new versioned path. */
export const ANDROID_APK = {
  version: "1.0.0",
  url: "https://downloads.scientfactory.com/scient-mobile/android/1.0.0-1/Scient-1.0.0.apk",
} as const;

/** Scient on the App Store (app 6833696373), live since 1.0.0 on 2026-12-06. */
export const IOS_APP_STORE_URL = "https://apps.apple.com/app/scient-ai-for-science/id6833696373";
