#!/usr/bin/env python3
"""CI me `flutter create` ke baad platform folder theek karta hai.

flutter create default deta hai: package com.example.*, label
"trinetra", koi permission nahi. TriNetra ko chahiye:
package com.trinetra.app, label TriNetra, internet/camera/mic/
notification/photo permission (call, live, upload, download).
Koi secret nahi, koi paisa nahi. File na mile to chup-chaap aage
badhta hai taaki ek platform ki kami se baki build na ruke.
"""
import pathlib
import re
import sys

APP = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "app")
PKG = "com.trinetra.app"


def edit(path, fn):
    if not path.exists():
        print(f"skip (nahi mila): {path}")
        return
    text = path.read_text(errors="ignore")
    new = fn(text)
    if new != text:
        path.write_text(new)
        print(f"theek kiya: {path}")


# --- Android: package id, label, permissions ---
def android_gradle(s):
    s = re.sub(r'applicationId\s*=\s*"[^"]*"', f'applicationId = "{PKG}"', s)
    s = re.sub(r"applicationId\s+'[^']*'", f"applicationId '{PKG}'", s)
    s = re.sub(r'namespace\s*=\s*"[^"]*"', f'namespace = "{PKG}"', s)
    return s


edit(APP / "android/app/build.gradle.kts", android_gradle)
edit(APP / "android/app/build.gradle", android_gradle)

PERMS = [
    "android.permission.INTERNET",
    "android.permission.ACCESS_NETWORK_STATE",
    "android.permission.CAMERA",
    "android.permission.RECORD_AUDIO",
    "android.permission.MODIFY_AUDIO_SETTINGS",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.READ_MEDIA_IMAGES",
    "android.permission.READ_MEDIA_VIDEO",
    "android.permission.READ_MEDIA_AUDIO",
    "android.permission.BLUETOOTH_CONNECT",
]


def android_manifest(s):
    s = re.sub(r'android:label="[^"]*"', 'android:label="TriNetra"', s)
    s = s.replace("com.example.trinetra", PKG)
    add = "".join(
        f'    <uses-permission android:name="{p}" />\n'
        for p in PERMS if p not in s)
    if add:
        s = s.replace("<application", add + "    <application", 1)
    if "android.hardware.camera" not in s:
        s = s.replace(
            "    <application",
            '    <uses-feature android:name="android.hardware.camera"'
            ' android:required="false" />\n'
            '    <uses-feature android:name="android.hardware.microphone"'
            ' android:required="false" />\n    <application', 1)
    return s


edit(APP / "android/app/src/main/AndroidManifest.xml", android_manifest)
main_activity = list((APP / "android/app/src/main").rglob("MainActivity.*"))
for f in main_activity:
    edit(f, lambda s: s.replace("com.example.trinetra", PKG))

# --- iOS / macOS: bundle id, naam, usage description ---
def pbxproj(s):
    return re.sub(r"PRODUCT_BUNDLE_IDENTIFIER = [^;]+;",
                  f"PRODUCT_BUNDLE_IDENTIFIER = {PKG};", s)


edit(APP / "ios/Runner.xcodeproj/project.pbxproj", pbxproj)
edit(APP / "macos/Runner.xcodeproj/project.pbxproj", pbxproj)

IOS_KEYS = {
    "CFBundleDisplayName": "TriNetra",
    "NSCameraUsageDescription":
        "TriNetra uses the camera for video calls, live and photos.",
    "NSMicrophoneUsageDescription":
        "TriNetra uses the microphone for calls and voice messages.",
    "NSPhotoLibraryUsageDescription":
        "TriNetra saves downloaded photos and videos to your gallery.",
    "NSPhotoLibraryAddUsageDescription":
        "TriNetra saves downloaded photos and videos to your gallery.",
}


def plist(s):
    for k, v in IOS_KEYS.items():
        if f"<key>{k}</key>" in s:
            s = re.sub(rf"(<key>{k}</key>\s*<string>)[^<]*(</string>)",
                       rf"\g<1>{v}\g<2>", s)
        else:
            s = s.replace("</dict>",
                          f"\t<key>{k}</key>\n\t<string>{v}</string>\n</dict>", 1)
    return s


edit(APP / "ios/Runner/Info.plist", plist)
edit(APP / "macos/Runner/Info.plist", plist)


def entitlements(s):
    for k in ("com.apple.security.network.client",
              "com.apple.security.device.camera",
              "com.apple.security.device.audio-input"):
        if k not in s:
            s = s.replace("</dict>",
                          f"\t<key>{k}</key>\n\t<true/>\n</dict>", 1)
    return s


for name in ("DebugProfile.entitlements", "Release.entitlements"):
    edit(APP / f"macos/Runner/{name}", entitlements)

print("patch_platforms pura")
