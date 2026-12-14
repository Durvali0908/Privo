/**
 * src/features/camera/useCameraSession.ts
 *
 * Manages saving protected camera images to Privo's permanent gallery
 * directory via `expo-file-system/legacy`.
 *
 * PRIVACY INVARIANT (Protected-Image-Only Policy)
 * -------------------------------------------------
 * This hook never accepts, copies, or writes a raw/unprotected `capturedUri`.
 * Only base64 image bytes returned by `/api/v1/session/{session_id}/protect`
 * (`ApplyProtectionResult`) can be written to `PRIVO_GALLERY_DIR_NAME`.
 */

import { useCallback, useState } from "react";
import * as FileSystem from "expo-file-system/legacy";

import { PRIVO_GALLERY_DIR_NAME } from "../../lib/constants";
import type {
    ApplyProtectionResult,
    SavedProtectedImage,
} from "../../types/protection";

export interface UseCameraSessionReturn {
    saving: boolean;
    saveError: string | null;
    savedImage: SavedProtectedImage | null;
    saveProtected: (
        sessionId: string,
        protectedResult: ApplyProtectionResult
    ) => Promise<SavedProtectedImage | null>;
    recordSavedProtected: (saved: SavedProtectedImage) => void;
    clearSessionSave: () => void;
}

function extensionFromContentType(contentType: string): "png" | "jpg" {
    return contentType.toLowerCase().includes("png") ? "png" : "jpg";
}

export function useCameraSession(): UseCameraSessionReturn {
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [savedImage, setSavedImage] = useState<SavedProtectedImage | null>(null);

    const saveProtected = useCallback(
        async (
            sessionId: string,
            protectedResult: ApplyProtectionResult
        ): Promise<SavedProtectedImage | null> => {
            const trimmedId = sessionId.trim();
            if (!trimmedId) {
                setSaveError("Session ID is required before saving a protected image.");
                return null;
            }

            if (!protectedResult || !protectedResult.base64) {
                setSaveError(
                    "No protected image is available to save. Apply protection first."
                );
                return null;
            }

            if (!FileSystem.documentDirectory) {
                setSaveError("Device document storage is unavailable.");
                return null;
            }

            setSaving(true);
            setSaveError(null);

            try {
                const galleryDir = `${FileSystem.documentDirectory}${PRIVO_GALLERY_DIR_NAME}/`;
                const dirInfo = await FileSystem.getInfoAsync(galleryDir);
                if (!dirInfo.exists) {
                    await FileSystem.makeDirectoryAsync(galleryDir, {
                        intermediates: true,
                    });
                }

                const ext = extensionFromContentType(protectedResult.contentType);
                const filename = `privo_protected_${Date.now()}.${ext}`;
                const destUri = `${galleryDir}${filename}`;

                await FileSystem.writeAsStringAsync(destUri, protectedResult.base64, {
                    encoding: FileSystem.EncodingType.Base64,
                });

                const saved: SavedProtectedImage = {
                    uri: destUri,
                    filename,
                    sessionId: trimmedId,
                    savedAt: new Date().toISOString(),
                    contentType: protectedResult.contentType,
                    facesProtected: protectedResult.headers.facesProtected,
                    textRegionsProtected:
                        protectedResult.headers.textRegionsProtected,
                    documentRegionsProtected:
                        protectedResult.headers.documentRegionsProtected,
                };

                setSavedImage(saved);
                return saved;
            } catch (err) {
                setSaveError(
                    err instanceof Error
                        ? `Could not save protected image: ${err.message}`
                        : "Could not save protected image."
                );
                return null;
            } finally {
                setSaving(false);
            }
        },
        []
    );

    const recordSavedProtected = useCallback((saved: SavedProtectedImage) => {
        setSavedImage(saved);
        setSaveError(null);
        setSaving(false);
    }, []);

    const clearSessionSave = useCallback(() => {
        setSavedImage(null);
        setSaveError(null);
        setSaving(false);
    }, []);

    return {
        saving,
        saveError,
        savedImage,
        saveProtected,
        recordSavedProtected,
        clearSessionSave,
    };
}
