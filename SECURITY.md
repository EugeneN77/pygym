# Security

This document describes PyGym's threat model and the hardening applied. No software can be guaranteed free of every vulnerability; this is what was reviewed and how risks are reduced.

## Threat model
PyGym is an offline learning app. The main risks are:

1. **Learner code** run in the Playground or in coding challenges (crashes, infinite loops, memory exhaustion, output floods, file writes).
2. **Other apps on the device** trying to reach PyGym's components or data.
3. **Data leaving the device** (privacy).
4. **Supply chain**: outdated libraries or build tools with known CVEs.

Learner code is code the device owner chose to run on their own device, so it is not treated as hostile in the way remote input is. The goal is that it cannot freeze, crash or corrupt the app, and that it has no more access than the app itself.

## Hardening
| Area | Measure |
|---|---|
| Code execution isolation | Python runs in a separate, non-exported Android process (`:python`). A crash or out-of-memory error there cannot take down the app or lose progress. |
| Time limits | A 10-second limit is enforced inside Python (trace hook). A hard backstop in the app kills the Python process after 15 seconds, which also stops long-running C-level calls. |
| Output and memory | Output is capped at 100,000 characters; `MemoryError` is reported cleanly. |
| File system | Learner code runs with its working directory set to a scratch folder in the app cache. |
| Network | The app declares **no** `INTERNET` permission (and removes any merged in by libraries), so learner code cannot make network requests. Cleartext traffic is disabled by the network security config as defence in depth. |
| Exported components | Only the launcher activity is exported (plus AndroidX's profile-installer receiver, which is protected by the system `DUMP` permission). The Python service is `exported="false"`. |
| Stored data | Progress is in app-private `SharedPreferences`. Backup and device transfer are restricted to the progress file. No secrets or credentials exist in the app. |
| Release build | `debuggable=false`, R8 minification and resource shrinking; signing keys live outside the repository (`keystore.properties`/environment, both git-ignored). |
| Dependencies | Built with current stable toolchain and libraries (AGP 9.5, Kotlin 2.4, Compose BOM 2026.12, AndroidX latest, Chaquopy 17 with Python 3.13). Android lint reports 0 errors. |
| Content | Lesson examples are executed at build time and quiz answers verified, so no broken or misleading code ships. The security module teaches defensive techniques only. |

## Known limitations
- Learner code has the same file access as the app's own sandbox (it could, for example, delete the scratch folder). Android's per-app sandbox keeps it away from other apps' data.
- Python's in-process trace-based limit can't interrupt a single long C call; the process-kill backstop covers that case after 15 seconds.
- The app has not had an independent third-party penetration test.

## Reporting a vulnerability
Please report security issues privately to _[add your security contact before publishing]_ rather than opening a public issue. Include steps to reproduce and the app version.
