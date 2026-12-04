# Security Summary

This walkthrough summarizes the security hardening, scoring integrity, and v2.1 application upgrades verified in **Aula Virtual · IPU Antonio López Fernández**.

## Key Vulnerabilities Identified & Remediated

1. **Exposed Default Passwords & Weak Offline Hashing in Client Bundle**
   - Removed `GROUP_DEFAULT_PASSWORDS` and hardcoded professor/group default passwords (`'1234'`, `'ipu121'`..`'ipu124'`) from client source files so credentials cannot be inspected in browser JS bundles.
   - Removed insecure non-cryptographic fallback hashing in `sha256Hex` (requiring native WebCrypto `crypto.subtle`).
   - Offline credentials are cached in `localStorage` only after a real verified server login succeeds.
   - Added optional `ADMIN_INITIAL_PASSWORD` bootstrap support in `.env.example`, server-side `isProfessorUsingDefaultPassword()` detection (`needsPasswordChange`), and a prominent UI reminder in `TeacherPanel` prompting Prof. Eduardo to update `'1234'` if still active.
   - Replaced `Math.random()` password suggestion in `TeacherPanel` with `window.crypto.getRandomValues`.

2. **Client-Trusted Task Grading & Quiz Lock Bypass**
   - Extracted pure deterministic task/rubric evaluation into `src/lib/taskScoring.ts` and moved authoritative task scoring to the Express + PostgreSQL server inside `upsertSubmissionRecord`. Any client-submitted `puntosAuto` value is ignored on `POST /api/submissions`.
   - Enforced `locked: true` quiz integrity server-side (`QUIZ_LOCKED:` returning HTTP `409`), clamping scores/totals and preventing attempt downgrades (`2 -> 1`).

3. **Brute-Force Protection, Forum Anti-Spoofing & HTTP Security Headers**
   - Added an in-memory sliding-window rate limiter on `POST /api/classroom/login` (`12` failed attempts per `5 min` keyed by IP + normalized username), returning HTTP `429` with retry countdown.
   - Enforced server-side group/role attribution on `POST /api/forum`, blocking students from posting with `"profesor"`, `"docente"`, or `"eduardosanam"` spoofing labels.
   - Applied `/api` security headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store`.

---

## PoC Verification

All checks were executed directly against the running Express + Cloud SQL PostgreSQL application (`http://127.0.0.1:3000`) and TypeScript/Vite build toolchain on `2026-12-04`:

1. **Build & Type Check (`compile_applet` & `lint_applet`)**
   - `vite build`: succeeded (`Build succeeded - the applet is compiled`).
   - `tsc --noEmit`: succeeded with `0` errors.
   - Production startup (`NODE_ENV=production PORT=3099 node server.ts`): started cleanly and bound to port `3099`.

2. **Version & Security Headers**
   - `GET /api/health` → HTTP `200`, `{"ok":true,"status":"ready"}`, headers `cache-control: no-store`, `referrer-policy: no-referrer`, `x-content-type-options: nosniff`.
   - `GET /api/server/status` → HTTP `200`, `"serverVersion":"pg-v2.1"`.
   - `GET /version.json` → HTTP `200`, `"version":"v2.1"`.

3. **Authentication & Route Protection**
   - `GET /api/submissions` (unauthenticated) → HTTP `401`, `{"ok":false,"error":"Tu sesión no está verificada con el servidor. Inicia sesión nuevamente."}`.
   - `POST /api/classroom/login` brute-force check (`13` sequential failed attempts on dummy account `poc_ratelimit_test`) → HTTP `401` on attempts `1..12`, HTTP `429` on attempt `13`.

4. **Server-Side Grading, Quiz Lock & Forum Anti-Spoofing**
   - Authenticated `12mo 1` (`200`), submitted `POST /api/submissions` for `tarea-cib-1` with invalid short text and spoofed `puntosAuto: 100` → HTTP `200` with authoritative server-computed `puntos: 0`.
   - Submitted `POST /api/submissions` for `quiz-clase-1` (`locked: true`) → first write HTTP `200`; second write attempting overwrite → HTTP `409` (`"Este cuestionario ya completó sus 2 intentos y está bloqueado."`).
   - Submitted `POST /api/forum` with spoofed `autor: "Prof. Eduardo Sanamé (Docente)"` using student token → HTTP `201`, persisted `autor: "Grupo 12mo 1 (12mo 1)"` instead of teacher label.
   - All PoC test rows (`2` submissions, `1` forum post) were deleted immediately after verification.
