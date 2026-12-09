# Security Summary

This walkthrough documents the security hardening, access isolation, performance optimization, and production-readiness verification completed for **Aula Virtual · IPU Antonio López Fernández** (`v2.5`).

## Key Vulnerabilities Identified & Remediated

1. **Cross-Group Submission Isolation & Reserved Grade Protection**
   - Hardened `POST /api/submissions` so non-professor accounts must match their authenticated group in **both** the `grupo` field and the `estudianteNombre` group prefix (`12mo X · Equipo Y`), blocking attempts to overwrite or lock another group's quiz or assignment.
   - Blocked student accounts from writing directly to the reserved `foro-evaluacion` grading identifier (`HTTP 403`).
   - Hardened `GET /api/submissions` to reject missing or mismatched group prefixes (`HTTP 403`) and moved student submission filtering into PostgreSQL using parameterized queries (`LOWER(TRIM(estudiante_nombre)) = ...`) rather than loading all groups' records into memory.

2. **Global Security Headers & Mutation Rate Limiting**
   - Applied `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()` across all HTML, static, and API responses (preserving iframe embedding compatibility by omitting `X-Frame-Options`), alongside `Cache-Control: no-store` on API and entry files.
   - Added bounded sliding-window rate limiting on login attempts (`12 / 5 min`) and mutation endpoints (`POST /api/submissions`, `POST /api/forum`, `POST /api/projects`), with automatic pruning of expired rate-limit entries.

3. **Portal Separation, Credential Hygiene & Authoritative Grading**
   - Verified dual-mode build isolation: `VITE_APP_MODE=student` completely omits `TeacherPanel` (`0` occurrences in student assets), while `VITE_APP_MODE=admin` isolates professor routes.
   - Maintained server-side `scrypt` password hashing, HMAC-signed session tokens (`SESSION_SECRET` / runtime secret), `needsPasswordChange` prompt when `'1234'` is active, authoritative server-side task grading, quiz attempt locking (`HTTP 409`), forum anti-spoofing, and binary/textual anti-duplicate checks on final projects.

4. **Mobile Performance, Bundle Splitting & PWA Precache Optimization**
   - Lazy-loaded secondary modules (`FinalProjectSection`, `ForumSection`, `PasswordLab`, and `TeacherPanel`) with React `Suspense` boundaries and deduplicated the initial boot sync effect in `src/App.tsx`.
   - Compressed the cover photo (`846 KB` → `190 KB`) and PWA 512px icons (`264 KB` → `85 KB`, `774 KB` → `83 KB`), removed an unused `399 KB` image asset, and excluded legacy v1 icons from Workbox precaching — reducing student offline precache weight from `~4.4 MB` to `1,702.92 KiB` (`17` entries).

---

## PoC Verification

All checks were executed directly against the running Express + Cloud SQL PostgreSQL application (`http://127.0.0.1:3000`), a clean production server instance (`PORT=3099`), and the TypeScript/Vite build pipeline on `2026-12-09`:

1. **Build, Type Check & Role Bundle Isolation**
   - `compile_applet` (`vite build`) & `lint_applet` (`tsc --noEmit`): passed with `0` errors.
   - `VITE_APP_MODE=student npm run build`: generated `17` precache entries totaling `1,702.92 KiB` (`~1.66 MiB`), with `0` references to `Panel Docente` in student JS chunks.
   - `VITE_APP_MODE=admin npm run build`: separated `TeacherPanel` into its own `237.56 kB` (`47.27 kB` gzip) lazy chunk.

2. **Headers, PWA Manifest & Missing-Chunk Handling**
   - `GET /` → `200`, `26.7 ms`, headers `x-content-type-options: nosniff`, `referrer-policy: no-referrer`, `permissions-policy: camera=(), microphone=(), geolocation=()`.
   - `GET /manifest.webmanifest` → `200`, valid JSON manifest (`id: "./?pwa=aula-v2"`, `short_name: "Aula IPU"`, v2 PNG icons).
   - `NODE_ENV=production` `GET /assets/missing-chunk-test.js` → `404 Not Found` (prevents stale HTML/JS cache loops).

3. **Unauthenticated Access, Rate Limiting & Cross-Group Authorization**
   - All `12` protected endpoints tested without credentials (`/api/users`, `/api/teams`, `/api/courses`, `/api/submissions`, `/api/projects`, `/api/projects/1/file`, `POST /api/submissions`, `POST /api/forum`, `POST /api/projects`, `PATCH /api/submissions/1/grade`, `POST /api/server/state`, `POST /api/records/clear-all`) returned `HTTP 401`.
   - `POST /api/classroom/login` brute-force test (`13` failed attempts on dummy user) → `HTTP 401` on `1..12`, `HTTP 429` on attempt `13`.
   - Logged in as student `12mo 1` (`200`):
     - Cross-group submission spoof (`grupo: "12mo 1"`, `estudianteNombre: "12mo 2 · Equipo 1"`) → `HTTP 403`.
     - Reserved `tareaId: "foro-evaluacion"` write → `HTTP 403`.
     - Cross-group / malformed-prefix `GET /api/submissions` → `HTTP 403`.
     - Cross-group team registration, cross-group project upload, and professor routes → `HTTP 403`.

4. **Grading, Anti-Duplicate & Concurrency Benchmark**
   - `evaluateTaskAutoScore`: rejected trivial input (`0/100`) and scored detailed student writing (`81/100`).
   - `buildProjectFingerprint` + `compareProjectFingerprints`: flagged exact duplicate (`isDuplicate: true`, `similarityPct: 100`) and permitted distinct documents (`isDuplicate: false`).
   - Warmed single `/api/server/status`: `148–168 ms`.
   - `30` concurrent `/api/server/status` requests: `1002.5 ms` total (`avg 760.4 ms`, `0` errors).
   - `20` concurrent authenticated `/api/courses` + `/api/submissions` requests: `915.7 ms` total (`avg 831.0 ms`, `0` errors).
