# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Session Token Exposure in Lock Doc | `src/lib/oemService.ts`, `firestore.rules` | 730, 545 | `examLocks/{lockId}` stored plaintext `sessionToken` and full `trackingCode`, readable by identity key. | High | Fixed | Removed `sessionToken` and full `trackingCode` from `examLocks`; kept only `trackingCodePrefix` (`OEM-XXX`) and verified resuming sessions via local `sessionToken` against `submissions/{trackingCode}`. |
| Vulnerable Excel Package | `package.json`, `src/lib/exportUtils.ts` | 29, 1 | `xlsx@0.18.5` had known prototype pollution and ReDoS advisories. | High | Fixed | Replaced `xlsx` with `write-excel-file/browser` and removed `xlsx` from `package.json`. |
| Spreadsheet Formula Injection | `src/lib/exportUtils.ts` | 13 | Student-entered fields (`Nom`, `Prénom`, `Établissement`) were written raw into Excel cells. | Medium | Fixed | Added `sanitizeSpreadsheetCell` to prefix leading `=`, `+`, `-`, `@`, `\t`, and `\r` characters with `'`. |
| SVG Script Risk & Image URL Validation | `src/lib/utils.ts`, `src/components/*` | 102 | Uploaded `image/svg+xml` passed through without rasterization and image sources were rendered directly. | Medium | Fixed | Removed SVG passthrough so all uploads rasterize to PNG/JPEG on canvas, and added `sanitizeSafeImageSrc` allowing only `data:image/(png\|jpeg\|jpg\|webp\|gif);base64,...` or `https://` URLs. |
| Technical Error Disclosure | `src/components/ErrorBoundary.tsx` | 34 | Unhandled runtime errors printed raw JSON/path metadata in the visible fallback UI. | Low | Fixed | Removed raw error payload rendering from `ErrorBoundary` and kept diagnostic logging restricted to development mode. |
| Admin Gate Brute-Force & Code Length | `src/components/AdminAccessModal.tsx`, `src/components/admin/AdminDashboard.tsx` | 53, 1113 | Unlimited consecutive retries were allowed on the hidden admin gate, with a 6-character minimum on updates. | Low | Fixed | Added a 3-attempt, 30-second cooldown lockout in `AdminAccessModal` and raised the minimum custom code length to 8 characters. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Browser API Key & Secrets | `firebase-applet-config.json`, `index.html` | Zero private API keys (such as Gemini or admin credentials) exist in client code; Firebase web config acts only as a public project identifier and requires HTTP referrer restrictions in Google Cloud Console. |
| Referrer, XSS & Build Hardening | `index.html`, `vite.config.ts` | Added `Referrer-Policy` (`strict-origin-when-cross-origin`), safe React JSX auto-escaping without `innerHTML`/`dangerouslySetInnerHTML`, `sanitizeSafeImageSrc` image validation, disabled production sourcemaps, stripped developer comments (`legalComments: 'none'`), and hashed opaque `assets/oem-[hash]` output filenames. |
| Database Access Control | `firestore.rules` | Default-deny catch-all, strict field allowlists (`hasAll`/`hasOnly`), server `request.time` validation, isolated `private/answerKey`, and `email_verified == true` enforcement on admin email checks. |

## PoC Verification

### 1. Exam Lock Session Token Exposure Prevention
#### Summary
| Field | Value |
|---|---|
| Issue Type | Sensitive Token Exposure in Lock Document |
| Impact | High |
| Affected File | `src/lib/oemService.ts:666`, `firestore.rules:276` |
| Test Scenario | `getDoc(doc(db, 'examLocks', 'OEM123__diallo_amadou_tse_askia_abc123'))` |

#### How It Was Fixed
Removed `sessionToken` and full `trackingCode` from `examLocks` writes and enforced `isValidExamLock` in `firestore.rules` so only `examId`, a 7-character `trackingCodePrefix`, and `createdAt` may exist.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | A student starts an exam at `startOrResumeStudentExam` (`src/lib/oemService.ts:708`). | Writes full `sessionToken` only inside `submissions/{trackingCode}` and writes only `trackingCodePrefix` (`OEM-XXX`) to `examLocks/{lockId}`. |
| 2 | Firestore evaluates `isValidExamLock(incoming())` (`firestore.rules:276`). | Rejects any write containing `sessionToken` or full `trackingCode` via `hasOnly(['examId', 'trackingCodePrefix', 'createdAt'])`. |
| 3 | An unauthorized party reads `examLocks/{lockId}`. | Receives only `trackingCodePrefix`; cannot obtain `sessionToken` or full `trackingCode`. |

#### Conclusion
**Fix Verified** - Reading an exam lock document no longer exposes any secret `sessionToken` or full `trackingCode`.

### 2. Spreadsheet Formula & Unsafe Image Payload Blocking
#### Summary
| Field | Value |
|---|---|
| Issue Type | Formula Injection & Unsafe Image Scheme Rendering |
| Impact | Medium |
| Affected File | `src/lib/exportUtils.ts:13`, `src/lib/utils.ts:85` |
| Test Scenario | Student name `=CMD\|'/C calc'!A0` or SVG `<img src="data:image/svg+xml;base64,...">` |

#### How It Was Fixed
Added `sanitizeSpreadsheetCell` on Excel exports and `sanitizeSafeImageSrc` on all rendered image URLs, plus canvas rasterization for uploaded images.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `exportResultsToExcel` processes `studentLastName = "=1+1"`. | `sanitizeSpreadsheetCell` (`src/lib/exportUtils.ts:13`) prepends `'` (`'=1+1`) before generating `.xlsx` via `write-excel-file/browser`. |
| 2 | A stored `imageUrl` with `data:image/svg+xml` or `javascript:` enters `sanitizeSafeImageSrc` (`src/lib/utils.ts:85`). | Fails the strict PNG/JPEG/WebP/GIF base64 or `https:` regex/protocol check and returns `""`. |

#### Conclusion
**Fix Verified** - Formula payloads export as literal text and unsafe image schemes are blocked before rendering.
