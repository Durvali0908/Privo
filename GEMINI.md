# PRIVO — PERMANENT PROJECT IDENTITY, ARCHITECTURE & CODING RULES

## 1. Core Project Identity & Research Scope
- **Project:** Privo (Privacy Intelligence System) — an evidence-based, attacker-aware Privacy Intelligence Assistant.
- **Attacker-Aware Boundary:** Means analyzing how exposed visual and metadata signals could be combined or misused. Never simulate crimes, predict specific attackers, or generate fear-based warnings.
- **What Privo Is NOT:** Not an OCR-only app, face-blur-only tool, metadata-stripper-only utility, custom deep-learning training project, or OSINT/cybercrime simulator.
- **Core Reasoning Chain:**
  `What information is exposed → What evidence reveals it → How signals are connected → Why the exposure matters → What protection reduces it`

## 2. Official Privo Reasoning Pipeline (Frozen Architecture)
Do not redesign or bypass this pipeline without identifying a concrete technical problem and getting explicit approval:
`Image Input → Trigger Engine → Session Manager → Session Token Generator → Metadata Extractor → Metadata Vault → Detection Engine → ROI Manager → Signal Classification Engine → Signal Ontology Manager → Signal Correlation Engine → Information Exposure Analysis Engine → Risk Scoring Engine → Privacy Heatmap Engine → Interactive Protection UI → ROI Protection Modules → Final Image Builder → Export Engine → Memory / Analytics (where implemented and authorized) → Session Termination`

## 3. Official Privacy Exposure Categories (10 Only)
1. Identity Exposure | 2. Child Safety Exposure | 3. Educational Exposure | 4. Workplace Exposure | 5. Location Exposure | 6. Financial Exposure | 7. Activity Exposure | 8. Contact Exposure | 9. Document Exposure | 10. Travel Exposure
- Map all detections strictly to these 10 categories. Never treat every detected object as an automatic privacy risk.

## 4. Repository Structure & Outdated Docs Warning
- **Active Mobile App (`D:\PrivoCEP\frontend\`):** Native Android app built with React Native, Expo SDK 57 (managed workflow), and TypeScript. Always read `frontend/AGENTS.md` and consult Expo SDK 57 rules before editing frontend files.
- **Legacy Prototype (`D:\PrivoCEP\frontend-web\`):** DO NOT touch or continue development in `frontend-web/`.
- **Active Backend (`D:\PrivoCEP\backend\`):** Python + FastAPI (reference implementation). Always run Python/pip via `.\.venv\Scripts\python.exe`.
- **Outdated Docs:** `PROJECT_STATUS.md` and `CLAUDE_HANDOFF.md` are historical and behind the actual codebase (~70% implemented). Treat the actual code in `backend/` and `frontend/` as the source of truth, and verify whether files are complete or zero-byte placeholders.

## 5. Hardware & Stack Constraints
- **Machine:** Lenovo IdeaPad, Intel i3 12th Gen, 8 GB RAM, Windows. Keep everything lightweight and CPU-friendly.
- **Forbidden Additions:** No heavy deep-learning models, custom CNN training, cloud infrastructure, unnecessary databases, or background services.
- **Forbidden in `frontend/`:** React web code, Vite, HTML tags, `.css` files, Tailwind CSS, `import.meta.env`, `URL.createObjectURL()`, or `<input type="file">`.

## 6. Privacy-by-Design & Protection Rules
- Every warning must cite concrete evidence (detected signal, metadata field, or correlation rule with confidence).
- Protection (blur, pixelation, masking, redaction, QR covering, metadata removal) must operate only on verified ROIs.
- **Protected-Image-Only Policy:** Never return or save an unprotected original image while reporting that protection succeeded. Raw/unprotected frames belong only to the temporary active session; only the final protected image may be saved to the Privo gallery.

## 7. Mandatory One-File-at-a-Time Rules (B.Sc. IT Mentorship Mode)
1. **Read Before Writing:** Inspect existing files, Pydantic schemas, TypeScript interfaces, endpoint paths, and dependencies before proposing changes.
2. **One File at a Time:** Modify or create strictly **one file per turn**. Never batch-generate or silently edit multiple files.
3. **Required Explanation Before Code:** For every proposed file edit, state:
   1. Existing problem
   2. Proposed solution
   3. Why the change is necessary
   4. Dependencies affected
   5. Complete revised file (only after approval, or clearly marked as proposal)
   6. Verification steps
   7. Remaining limitations
4. **Wait for Explicit Approval:** Stop after each single-file proposal/edit and wait for user approval before moving to the next file.
5. **Honest Reporting:** Never assume a feature works just because its UI or file exists, and never claim tests passed without running them.