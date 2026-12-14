/**
 * src/types/protection.ts
 *
 * TypeScript contracts for Privo's image protection and
 * protected-only gallery save workflow.
 *
 * Aligns with:
 *   - frontend/src/lib/api.ts (applyProtection, ProtectionRequestPayload)
 *   - backend/app/api/v1/endpoints/protect.py
 *   - backend/app/pipeline/export/final_image_builder.py (ProtectionRequest)
 */

import type {
    FaceProtectionMode,
    TextProtectionMode,
    ProtectionRequestPayload,
    ProtectionHeaders,
    ApplyProtectionResult,
} from "../lib/api";

export type {
    FaceProtectionMode,
    TextProtectionMode,
    ProtectionRequestPayload,
    ProtectionHeaders,
    ApplyProtectionResult,
};

/**
 * Required (non-optional) protection form state matching backend defaults in
 * `backend/app/pipeline/export/final_image_builder.py`:
 *   - protect_faces: true
 *   - face_mode: "blur"
 *   - protect_text: false
 *   - text_mode: "redact"
 *   - protect_documents: true
 */
export interface ProtectionOptions {
    protect_faces: boolean;
    face_mode: FaceProtectionMode;
    protect_text: boolean;
    text_mode: TextProtectionMode;
    protect_documents: boolean;
}

/**
 * Lifecycle state for applying protection and saving the protected image.
 */
export type ProtectionStepStatus =
    | "idle"
    | "applying"
    | "protected"
    | "saving"
    | "saved"
    | "error";

/**
 * Metadata for a protected image saved to `FileSystem.documentDirectory`
 * under `PRIVO_GALLERY_DIR_NAME` (`privo_gallery/`).
 */
export interface SavedProtectedImage {
    uri: string;
    filename: string;
    sessionId: string;
    savedAt: string;
    contentType: string;
    facesProtected: number;
    textRegionsProtected: number;
    documentRegionsProtected: number;
}
