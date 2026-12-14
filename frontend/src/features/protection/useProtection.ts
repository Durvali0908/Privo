/**
 * src/features/protection/useProtection.ts
 *
 * Reusable React hook managing Privo's image protection and
 * protected-only gallery save workflow for both Camera and Upload flows.
 *
 * PRIVACY INVARIANT (Protected-Image-Only Policy)
 * -------------------------------------------------
 * This hook accepts only a backend `sessionId` and writes only the
 * protected image bytes returned by `applyProtection()`. It never accepts,
 * copies, or saves any raw/unprotected local image URI.
 */

import { useState, useCallback, useMemo } from "react";
import * as FileSystem from "expo-file-system/legacy";

import { applyProtection, PrivoApiError } from "../../lib/api";
import { PRIVO_GALLERY_DIR_NAME } from "../../lib/constants";
import type {
    ApplyProtectionResult,
    ProtectionOptions,
    ProtectionStepStatus,
    SavedProtectedImage,
} from "../../types/protection";

export const DEFAULT_PROTECTION_OPTIONS: ProtectionOptions = {
    protect_faces: true,
    face_mode: "blur",
    protect_text: false,
    text_mode: "redact",
    protect_documents: true,
};

export interface UseProtectionReturn {
    options: ProtectionOptions;
    setOptions: React.Dispatch<React.SetStateAction<ProtectionOptions>>;
    updateOption: <K extends keyof ProtectionOptions>(
        key: K,
        value: ProtectionOptions[K]
    ) => void;
    resetOptions: () => void;

    status: ProtectionStepStatus;
    protectedResult: ApplyProtectionResult | null;
    previewDataUri: string | null;
    savedImage: SavedProtectedImage | null;
    error: string | null;

    runProtection: (
        sessionId: string,
        overrideOptions?: Partial<ProtectionOptions>
    ) => Promise<ApplyProtectionResult | null>;
    saveProtectedToGallery: (
        sessionId: string,
        resultToSave?: ApplyProtectionResult
    ) => Promise<SavedProtectedImage | null>;
    resetProtection: () => void;
}

function extensionFromContentType(contentType: string): "png" | "jpg" {
    return contentType.toLowerCase().includes("png") ? "png" : "jpg";
}

export function useProtection(): UseProtectionReturn {
    const [options, setOptions] = useState<ProtectionOptions>(
        DEFAULT_PROTECTION_OPTIONS
    );
    const [status, setStatus] = useState<ProtectionStepStatus>("idle");
    const [protectedResult, setProtectedResult] =
        useState<ApplyProtectionResult | null>(null);
    const [savedImage, setSavedImage] = useState<SavedProtectedImage | null>(
        null
    );
    const [error, setError] = useState<string | null>(null);

    const previewDataUri = useMemo(() => {
        if (!protectedResult) return null;
        return `data:${protectedResult.contentType};base64,${protectedResult.base64}`;
    }, [protectedResult]);

    const updateOption = useCallback(
        <K extends keyof ProtectionOptions>(key: K, value: ProtectionOptions[K]) => {
            setOptions((prev) => ({ ...prev, [key]: value }));
        },
        []
    );

    const resetOptions = useCallback(() => {
        setOptions(DEFAULT_PROTECTION_OPTIONS);
    }, []);

    const resetProtection = useCallback(() => {
        setProtectedResult(null);
        setSavedImage(null);
        setError(null);
        setStatus("idle");
    }, []);

    const runProtection = useCallback(
        async (
            sessionId: string,
            overrideOptions?: Partial<ProtectionOptions>
        ): Promise<ApplyProtectionResult | null> => {
            const trimmedId = sessionId.trim();
            if (!trimmedId) {
                setError("No active analysis session is available for protection.");
                setStatus("error");
                return null;
            }

            const mergedOptions: ProtectionOptions = {
                ...options,
                ...overrideOptions,
            };

            setStatus("applying");
            setError(null);
            setProtectedResult(null);
            setSavedImage(null);

            try {
                const result = await applyProtection(trimmedId, mergedOptions);
                setProtectedResult(result);
                setStatus("protected");
                return result;
            } catch (err) {
                if (err instanceof PrivoApiError) {
                    setError(err.message);
                } else if (err instanceof Error) {
                    setError(err.message);
                } else {
                    setError("Could not apply protections. Please try again.");
                }
                setStatus("error");
                return null;
            }
        },
        [options]
    );

    const saveProtectedToGallery = useCallback(
        async (
            sessionId: string,
            resultToSave?: ApplyProtectionResult
        ): Promise<SavedProtectedImage | null> => {
            const trimmedId = sessionId.trim();
            if (!trimmedId) {
                setError("Session ID is required before saving a protected image.");
                setStatus("error");
                return null;
            }

            // Fail closed: never copy or fall back to a raw/unprotected image URI.
            const target = resultToSave ?? protectedResult;
            if (!target || !target.base64) {
                setError(
                    "No protected image is available to save. Apply protection first."
                );
                setStatus("error");
                return null;
            }

            if (!FileSystem.documentDirectory) {
                setError("Device document storage is unavailable.");
                setStatus("error");
                return null;
            }

            setStatus("saving");
            setError(null);

            try {
                const galleryDir = `${FileSystem.documentDirectory}${PRIVO_GALLERY_DIR_NAME}/`;
                const dirInfo = await FileSystem.getInfoAsync(galleryDir);
                if (!dirInfo.exists) {
                    await FileSystem.makeDirectoryAsync(galleryDir, {
                        intermediates: true,
                    });
                }

                const ext = extensionFromContentType(target.contentType);
                const filename = `privo_protected_${Date.now()}.${ext}`;
                const destUri = `${galleryDir}${filename}`;

                await FileSystem.writeAsStringAsync(destUri, target.base64, {
                    encoding: FileSystem.EncodingType.Base64,
                });

                const saved: SavedProtectedImage = {
                    uri: destUri,
                    filename,
                    sessionId: trimmedId,
                    savedAt: new Date().toISOString(),
                    contentType: target.contentType,
                    facesProtected: target.headers.facesProtected,
                    textRegionsProtected: target.headers.textRegionsProtected,
                    documentRegionsProtected: target.headers.documentRegionsProtected,
                };

                setSavedImage(saved);
                setStatus("saved");
                return saved;
            } catch (err) {
                setError(
                    err instanceof Error
                        ? `Could not save protected image: ${err.message}`
                        : "Could not save protected image."
                );
                setStatus("error");
                return null;
            }
        },
        [protectedResult]
    );

    return {
        options,
        setOptions,
        updateOption,
        resetOptions,
        status,
        protectedResult,
        previewDataUri,
        savedImage,
        error,
        runProtection,
        saveProtectedToGallery,
        resetProtection,
    };
}
