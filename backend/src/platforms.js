// TriNetra sabhi OS ki suchi — sach ke sath.
// status: 'build' = GitHub Actions se asal build banta hai
//         'web'   = web/PWA se chalega, alag signed app abhi nahi
//         'later' = alag SDK/khata chahiye, abhi nahi ban sakta
// Download link sirf env se aayega (DOWNLOAD_URL_<ID>), jhootha link nahi.

export const PLATFORMS = [
  { id: 'android', label: 'Android', status: 'build', artifact: 'APK / AAB', note: 'Flutter build, GitHub Actions se' },
  { id: 'ios', label: 'iOS (iPhone)', status: 'build', artifact: 'Runner.app (unsigned)', note: 'Signed IPA ke liye Apple Developer khata chahiye' },
  { id: 'ipados', label: 'iPadOS', status: 'build', artifact: 'Runner.app (unsigned)', note: 'iOS build hi iPad par, signed ke liye Apple khata' },
  { id: 'web', label: 'Web / PWA', status: 'build', artifact: 'Web build', note: 'Browser me chalega, install bhi hoga' },
  { id: 'windows', label: 'Windows', status: 'build', artifact: 'Windows Release folder', note: 'Flutter build, signed installer ke liye certificate chahiye' },
  { id: 'macos', label: 'macOS', status: 'build', artifact: 'macOS .app (unsigned)', note: 'Notarized signed ke liye Apple Developer khata chahiye' },
  { id: 'linux', label: 'Linux', status: 'build', artifact: 'Linux bundle', note: 'Flutter build, sabhi bade distro par' },
  { id: 'chromeos', label: 'ChromeOS', status: 'web', artifact: 'PWA / Android APK', note: 'Web/PWA chalega, Android app bhi lag sakta hai' },
  { id: 'androidtv', label: 'Android TV', status: 'web', artifact: 'Android APK', note: 'Wahi Android APK, TV remote ke liye alag jaanch baki' },
  { id: 'fireos', label: 'Fire OS (Amazon)', status: 'web', artifact: 'Android APK', note: 'Android APK chalega, Amazon store khata alag lagega' },
  { id: 'visionos', label: 'visionOS (Apple Vision Pro)', status: 'later', artifact: null, note: 'iPad app compatibility me chal sakta hai, asal visionOS app ke liye Swift/Xcode aur Apple khata chahiye' },
  { id: 'watchos', label: 'watchOS (Apple Watch)', status: 'later', artifact: null, note: 'Companion watch app alag Swift me banega, Apple khata chahiye' },
  { id: 'tvos', label: 'tvOS (Apple TV)', status: 'later', artifact: null, note: 'Alag Swift/TVML app aur Apple khata chahiye' },
  { id: 'wearos', label: 'Wear OS (ghadi)', status: 'later', artifact: null, note: 'Companion ghadi app alag Android module me banega' },
  { id: 'harmonyos', label: 'HarmonyOS (Huawei)', status: 'later', artifact: null, note: 'ArkTS ya Flutter fork chahiye, Huawei developer khata lagega' },
  { id: 'kaios', label: 'KaiOS', status: 'web', artifact: 'Web app', note: 'Halka web roop chalega, KaiStore khata alag lagega' },
  { id: 'tizen', label: 'Tizen (Samsung TV/ghadi)', status: 'web', artifact: 'Web app package', note: 'TV web package banega, Samsung khata aur jaanch lagegi' },
  { id: 'webos', label: 'webOS (LG TV)', status: 'web', artifact: 'Web app package', note: 'TV web package banega, LG khata aur jaanch lagegi' },
  { id: 'freebsd', label: 'FreeBSD', status: 'later', artifact: null, note: 'Flutter ka official support nahi, web chalega' },
  { id: 'openbsd', label: 'OpenBSD', status: 'later', artifact: null, note: 'Flutter ka official support nahi, web chalega' },
  { id: 'netbsd', label: 'NetBSD', status: 'later', artifact: null, note: 'Flutter ka official support nahi, web chalega' },
  { id: 'solaris', label: 'Solaris / illumos', status: 'later', artifact: null, note: 'Flutter ka official support nahi, web chalega' },
  { id: 'haiku', label: 'Haiku', status: 'later', artifact: null, note: 'Flutter ka official support nahi, web chalega' },
  { id: 'fuchsia', label: 'Fuchsia', status: 'later', artifact: null, note: 'Aam user ke liye uplabdh nahi, web chalega' },
];

const UA_RULES = [
  ['visionos', /Vision|visionOS/i],
  ['watchos', /Watch.*OS|watchOS/i],
  ['tvos', /AppleTV|tvOS/i],
  ['wearos', /Wear OS|WearOS/i],
  ['harmonyos', /HarmonyOS|OpenHarmony/i],
  ['kaios', /KAIOS/i],
  ['tizen', /Tizen/i],
  ['webos', /Web0S|webOS/i],
  ['androidtv', /Android TV|BRAVIA|SHIELD/i],
  ['fireos', /Fire OS|AFT[A-Z]{2}/i],
  ['chromeos', /CrOS/i],
  ['ipados', /iPad/i],
  ['ios', /iPhone|iPod/i],
  ['android', /Android/i],
  ['windows', /Windows/i],
  ['macos', /Macintosh|Mac OS/i],
  ['linux', /Linux|X11/i],
];

export function detectOs(userAgent = '') {
  for (const [id, re] of UA_RULES) if (re.test(userAgent)) return id;
  return 'web';
}

export function platformList(env = process.env, userAgent = '') {
  const detected = detectOs(userAgent);
  const rows = PLATFORMS.map((p) => ({
    ...p,
    downloadUrl: env[`DOWNLOAD_URL_${p.id.toUpperCase()}`] || null,
    detected: p.id === detected,
  }));
  // Pehchana gaya OS sabse upar, baki usi kram me.
  rows.sort((a, b) => Number(b.detected) - Number(a.detected));
  return { detected, platforms: rows };
}
