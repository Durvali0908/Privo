# PRIVO — PROJECT IDENTITY, ARCHITECTURE & AI CODING RULES

## 1. Core Project Identity
- **Project Name:** Privo (Privacy Intelligence System)
- **Definition:** An evidence-based, attacker-aware Privacy Intelligence Assistant that detects privacy-sensitive information in images, correlates visible and metadata signals, explains what information becomes exposed, and gives users control to protect it before sharing.
- **Core Philosophy:** Detection alone is not enough. Every warning must follow:
  `What information is exposed → What evidence reveals it → How signals are connected → Why the exposure matters → What protection reduces it`
- **What Privo Is NOT:** Not an OCR-only app, face-blur-only utility, metadata-stripper-only tool, custom deep-learning training project, or cybercrime/OSINT simulator.

## 2. Official Privo Reasoning Pipeline (Frozen Architecture)
Do not redesign or bypass this pipeline without identifying a concrete technical bug and getting explicit approval:
`Image Input → Trigger Engine → Session Manager → Session Token Generator → Metadata Extractor → Metadata Vault → Detection Engine → ROI Manager → Signal Classification Engine → Signal Ontology Manager → Signal Correlation Engine → Information Exposure Analysis Engine → Risk Scoring Engine → Privacy Heatmap Engine → Interactive Protection UI → ROI Protection Modules → Final Image Builder → Export Engine → Memory / Analytics (consented) → Session Termination`

## 3. Official Privacy Exposure Categories
All detected signals must map strictly to these 10 categories (never treat every detected object as an automatic risk):
1. Identity Exposure
2. Child Safety Exposure
3. Educational Exposure
4. Workplace Exposure
5. Location Exposure
6. Financial Exposure
7. Activity Exposure
8. Contact Exposure
9. Document Exposure
10. Travel Exposure

## 4. Hardware & Stack Constraints
- **Development Machine:** Windows laptop, Intel i3 12th Gen, 8 GB RAM. Keep all implementations lightweight, CPU-friendly, and maintainable. Do not introduce heavy deep-learning models, cloud services, or unnecessary dependencies.
- **Backend (`D:\PrivoCEP\backend`):** Python + FastAPI.
  - Always invoke Python and pip via `.\.venv\Scripts\python.exe` (do not run bare `pip` commands).
  - Use established support libraries already integrated in the repo: OpenCV, MediaPipe, Tesseract OCR (`pytesseract`), NumPy, and ExifTool.
- **Frontend (`D:\PrivoCEP\frontend`):** Native Android mobile app built with React Native, Expo SDK 57 (managed workflow), and TypeScript.
  - **STRICTLY FORBIDDEN in `frontend/`:** React web code, Vite, HTML tags, `.css` files, Tailwind CSS, `import.meta.env`, `URL.createObjectURL()`, or browser `<input type="file">`.

## 5. System & Privacy-by-Design Rules
- **Evidence-Based Reasoning:** Every alert must cite a detected visual signal, extracted metadata field, or documented correlation rule with confidence details. Never fabricate metrics or vague claims.
- **Protection Integrity:** Protection (blur, pixelation, masking, redaction, QR covering, metadata removal) must execute only on verified Regions of Interest (ROIs). Never return or save an unprotected image while reporting that protection succeeded.
- **User Control & Retention:** Preserve the original image only for the active temporary analysis session; the saved gallery output must be the final protected image.

## 6. Mandatory Workflow Rules (Zero-Risk Protocol)
Approximately 70% of this repository is already implemented and working. To prevent regressions:
1. **Inspect Before Acting:** Always read `PROJECT_STATUS.md`, `CLAUDE_HANDOFF.md`, and all directly connected/imported files before proposing or writing any code. Verify existing Pydantic schemas, TypeScript interfaces, endpoint paths, and function signatures first.
2. **One File at a Time:** Create or modify strictly **one file per response**. Never silently edit multiple files in a single step.
3. **Explain Before Coding:** Before showing or applying code, clearly state:
   - Existing problem or missing integration
   - Proposed solution
   - Why this change is necessary
   - Dependencies and frontend/backend contracts affected
4. **Wait for Explicit Approval:** After presenting the single-file change (and complete revised file when requested), stop and wait for explicit user approval before moving to the next file.
5. **Do Not Break Working Modules:** Never rewrite completed files unnecessarily, rename existing API contract fields, create empty placeholder files, or introduce speculative abstractions.
6. **Verify Honestly:** Provide exact PowerShell commands to test the modified file and honestly disclose any edge cases or untested paths.