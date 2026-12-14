/**
 * src/features/protection/ProtectionPanel.tsx
 *
 * Reusable protection configuration, preview, and protected-only save panel
 * shared by CameraView and UploadZone after `/api/v1/analyze` succeeds.
 *
 * PRIVACY INVARIANT (Protected-Image-Only Policy)
 * -------------------------------------------------
 * The Save button is rendered ONLY after `protectedResult` is returned by
 * `useProtection().runProtection(sessionId)`. This component never exposes an
 * action to save a raw or unprotected image.
 */

import React from "react";
import {
    ActivityIndicator,
    Image,
    Pressable,
    StyleSheet,
    Switch,
    Text,
    View,
} from "react-native";

import { useProtection } from "./useProtection";
import type { DetectionSummary } from "../../types/analysis";
import type {
    FaceProtectionMode,
    ProtectionOptions,
    SavedProtectedImage,
    TextProtectionMode,
} from "../../types/protection";

export interface ProtectionPanelProps {
    sessionId: string;
    detection?: DetectionSummary | null;
    onProtectedSaved?: (saved: SavedProtectedImage) => void;
    onCancel?: () => void;
}

const FACE_MODES: Array<{ value: FaceProtectionMode; label: string }> = [
    { value: "blur", label: "Blur" },
    { value: "pixelate", label: "Pixelate" },
    { value: "mask", label: "Mask" },
];

const TEXT_MODES: Array<{ value: TextProtectionMode; label: string }> = [
    { value: "redact", label: "Redact" },
    { value: "blur", label: "Blur" },
];

function ModeSelector<T extends string>({
    options,
    selected,
    disabled,
    onSelect,
}: {
    options: Array<{ value: T; label: string }>;
    selected: T;
    disabled: boolean;
    onSelect: (value: T) => void;
}) {
    return (
        <View style={styles.modeRow}>
            {options.map((opt) => {
                const active = opt.value === selected;
                return (
                    <Pressable
                        key={opt.value}
                        style={({ pressed }) => [
                            styles.modePill,
                            active && styles.modePillActive,
                            disabled && styles.controlDisabled,
                            pressed && !disabled && styles.pressed,
                        ]}
                        onPress={() => onSelect(opt.value)}
                        disabled={disabled}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active, disabled }}
                    >
                        <Text
                            style={[
                                styles.modePillText,
                                active && styles.modePillTextActive,
                            ]}
                        >
                            {opt.label}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

export function ProtectionPanel({
    sessionId,
    detection,
    onProtectedSaved,
    onCancel,
}: ProtectionPanelProps) {
    const {
        options,
        updateOption,
        status,
        protectedResult,
        previewDataUri,
        savedImage,
        error,
        runProtection,
        saveProtectedToGallery,
        resetProtection,
    } = useProtection();

    const isApplying = status === "applying";
    const isSaving = status === "saving";
    const busy = isApplying || isSaving;

    const handleOptionChange = <K extends keyof ProtectionOptions>(
        key: K,
        value: ProtectionOptions[K]
    ) => {
        if (protectedResult || savedImage) {
            resetProtection();
        }
        updateOption(key, value);
    };

    const handleApply = async () => {
        await runProtection(sessionId);
    };

    const handleSaveProtected = async () => {
        const saved = await saveProtectedToGallery(sessionId);
        if (saved) {
            onProtectedSaved?.(saved);
        }
    };

    return (
        <View style={styles.container}>
            {/* Header & detection context */}
            <View style={styles.headerBlock}>
                <Text style={styles.title}>Protect Sensitive Regions</Text>
                <Text style={styles.subtitle}>
                    Choose which detections to mask before saving. Metadata is also
                    stripped when building the protected image.
                </Text>

                {detection && detection.success ? (
                    <View style={styles.detectionContext}>
                        <Text style={styles.detectionContextText}>
                            Detected: {detection.face_count} face
                            {detection.face_count !== 1 ? "s" : ""} ·{" "}
                            {detection.text_count} text region
                            {detection.text_count !== 1 ? "s" : ""} ·{" "}
                            {detection.qr_count} QR code
                            {detection.qr_count !== 1 ? "s" : ""}
                        </Text>
                        {detection.qr_count > 0 ? (
                            <Text style={styles.qrNote}>
                                Note: QR code pixel masking is not yet available on the
                                server.
                            </Text>
                        ) : null}
                    </View>
                ) : null}
            </View>

            {/* Face protection control */}
            <View style={styles.controlCard}>
                <View style={styles.switchRow}>
                    <View style={styles.switchLabelBlock}>
                        <Text style={styles.controlTitle}>Face Protection</Text>
                        <Text style={styles.controlDescription}>
                            Obscures detected faces using blur, pixelation, or solid mask.
                        </Text>
                    </View>
                    <Switch
                        value={options.protect_faces}
                        onValueChange={(val) => handleOptionChange("protect_faces", val)}
                        disabled={busy}
                        trackColor={{ false: "#334155", true: "#7C3AED" }}
                        thumbColor="#F1F5F9"
                    />
                </View>

                <ModeSelector
                    options={FACE_MODES}
                    selected={options.face_mode}
                    disabled={busy || !options.protect_faces}
                    onSelect={(mode) => handleOptionChange("face_mode", mode)}
                />
            </View>

            {/* Document protection control */}
            <View style={styles.controlCard}>
                <View style={styles.switchRow}>
                    <View style={styles.switchLabelBlock}>
                        <Text style={styles.controlTitle}>Document Protection</Text>
                        <Text style={styles.controlDescription}>
                            Fully redacts all detected text regions when identity or
                            government documents (such as Aadhaar, PAN, or passport) are
                            classified.
                        </Text>
                    </View>
                    <Switch
                        value={options.protect_documents}
                        onValueChange={(val) =>
                            handleOptionChange("protect_documents", val)
                        }
                        disabled={busy}
                        trackColor={{ false: "#334155", true: "#7C3AED" }}
                        thumbColor="#F1F5F9"
                    />
                </View>
            </View>

            {/* Text protection control */}
            <View style={styles.controlCard}>
                <View style={styles.switchRow}>
                    <View style={styles.switchLabelBlock}>
                        <Text style={styles.controlTitle}>Text Protection</Text>
                        <Text style={styles.controlDescription}>
                            Redacts or blurs all detected text regions when document-level
                            redaction did not already run.
                        </Text>
                    </View>
                    <Switch
                        value={options.protect_text}
                        onValueChange={(val) => handleOptionChange("protect_text", val)}
                        disabled={busy}
                        trackColor={{ false: "#334155", true: "#7C3AED" }}
                        thumbColor="#F1F5F9"
                    />
                </View>

                <ModeSelector
                    options={TEXT_MODES}
                    selected={options.text_mode}
                    disabled={busy || !options.protect_text}
                    onSelect={(mode) => handleOptionChange("text_mode", mode)}
                />
            </View>

            {/* Primary action — Apply Protection */}
            <Pressable
                style={({ pressed }) => [
                    styles.primaryButton,
                    (busy || !sessionId.trim()) && styles.controlDisabled,
                    pressed && !busy && styles.pressed,
                ]}
                onPress={handleApply}
                disabled={busy || !sessionId.trim()}
                accessibilityRole="button"
                accessibilityState={{ disabled: busy || !sessionId.trim() }}
            >
                {isApplying ? (
                    <View style={styles.loadingRow}>
                        <ActivityIndicator size="small" color="#FFFFFF" />
                        <Text style={styles.primaryButtonText}>
                            Applying Protection…
                        </Text>
                    </View>
                ) : (
                    <Text style={styles.primaryButtonText}>
                        {protectedResult ? "Re-apply Protection" : "Apply Protection"}
                    </Text>
                )}
            </Pressable>

            {/* Inline error feedback */}
            {error ? (
                <View style={styles.errorBox} accessibilityRole="alert">
                    <Text style={styles.errorText}>{error}</Text>
                </View>
            ) : null}

            {/* Protected image preview & save action — only rendered after protection succeeds */}
            {protectedResult && previewDataUri ? (
                <View style={styles.previewCard}>
                    <Text style={styles.previewTitle}>Protected Image Preview</Text>

                    <Image
                        source={{ uri: previewDataUri }}
                        style={styles.previewImage}
                        resizeMode="contain"
                    />

                    <View style={styles.statsBlock}>
                        <Text style={styles.statText}>
                            Faces protected: {protectedResult.headers.facesProtected}
                        </Text>
                        <Text style={styles.statText}>
                            Document regions protected:{" "}
                            {protectedResult.headers.documentRegionsProtected}
                        </Text>
                        <Text style={styles.statText}>
                            Text regions protected:{" "}
                            {protectedResult.headers.textRegionsProtected}
                        </Text>
                    </View>

                    <Pressable
                        style={({ pressed }) => [
                            styles.saveButton,
                            (busy || status === "saved") && styles.controlDisabled,
                            pressed && !busy && status !== "saved" && styles.pressed,
                        ]}
                        onPress={handleSaveProtected}
                        disabled={busy || status === "saved"}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: busy || status === "saved" }}
                    >
                        {isSaving ? (
                            <View style={styles.loadingRow}>
                                <ActivityIndicator size="small" color="#FFFFFF" />
                                <Text style={styles.primaryButtonText}>
                                    Saving Protected Image…
                                </Text>
                            </View>
                        ) : (
                            <Text style={styles.primaryButtonText}>
                                {status === "saved"
                                    ? "Saved to Privo Gallery"
                                    : "Save Protected Image to Privo Gallery"}
                            </Text>
                        )}
                    </Pressable>
                </View>
            ) : null}

            {/* Saved confirmation */}
            {status === "saved" && savedImage ? (
                <View style={styles.savedBox}>
                    <Text style={styles.savedTitle}>
                        Protected image saved to Privo Gallery
                    </Text>
                    <Text style={styles.savedDetail}>{savedImage.filename}</Text>
                </View>
            ) : null}

            {/* Optional cancel / back action */}
            {onCancel ? (
                <Pressable
                    style={({ pressed }) => [
                        styles.secondaryButton,
                        busy && styles.controlDisabled,
                        pressed && !busy && styles.pressed,
                    ]}
                    onPress={onCancel}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: busy }}
                >
                    <Text style={styles.secondaryButtonText}>Back</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        gap: 12,
        paddingTop: 8,
    },
    headerBlock: {
        gap: 6,
    },
    title: {
        fontSize: 18,
        fontWeight: "700",
        color: "#F1F5F9",
    },
    subtitle: {
        fontSize: 13,
        color: "#94A3B8",
        lineHeight: 19,
    },
    detectionContext: {
        backgroundColor: "#0F172A",
        borderWidth: 1,
        borderColor: "#334155",
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginTop: 4,
        gap: 4,
    },
    detectionContextText: {
        fontSize: 12,
        fontWeight: "600",
        color: "#F1F5F9",
    },
    qrNote: {
        fontSize: 12,
        color: "#FCD34D",
        lineHeight: 17,
    },
    controlCard: {
        backgroundColor: "#0F172A",
        borderWidth: 1,
        borderColor: "#334155",
        borderRadius: 12,
        padding: 14,
        gap: 12,
    },
    switchRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    switchLabelBlock: {
        flex: 1,
        gap: 3,
    },
    controlTitle: {
        fontSize: 15,
        fontWeight: "600",
        color: "#F1F5F9",
    },
    controlDescription: {
        fontSize: 12,
        color: "#94A3B8",
        lineHeight: 18,
    },
    modeRow: {
        flexDirection: "row",
        gap: 8,
    },
    modePill: {
        flex: 1,
        borderWidth: 1,
        borderColor: "#334155",
        backgroundColor: "#1E293B",
        borderRadius: 8,
        paddingVertical: 8,
        alignItems: "center",
    },
    modePillActive: {
        backgroundColor: "rgba(124,58,237,0.25)",
        borderColor: "#8B5CF6",
    },
    modePillText: {
        fontSize: 13,
        fontWeight: "500",
        color: "#94A3B8",
    },
    modePillTextActive: {
        color: "#F1F5F9",
        fontWeight: "600",
    },
    primaryButton: {
        backgroundColor: "#7C3AED",
        borderRadius: 10,
        paddingVertical: 14,
        paddingHorizontal: 16,
        alignItems: "center",
    },
    saveButton: {
        backgroundColor: "#10B981",
        borderRadius: 10,
        paddingVertical: 14,
        paddingHorizontal: 16,
        alignItems: "center",
    },
    primaryButtonText: {
        color: "#FFFFFF",
        fontSize: 15,
        fontWeight: "600",
    },
    secondaryButton: {
        borderWidth: 1,
        borderColor: "#334155",
        borderRadius: 10,
        paddingVertical: 13,
        alignItems: "center",
    },
    secondaryButtonText: {
        color: "#94A3B8",
        fontSize: 14,
        fontWeight: "600",
    },
    loadingRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    controlDisabled: {
        opacity: 0.45,
    },
    pressed: {
        opacity: 0.8,
    },
    previewCard: {
        backgroundColor: "#0F172A",
        borderWidth: 1,
        borderColor: "#334155",
        borderRadius: 12,
        padding: 14,
        gap: 12,
    },
    previewTitle: {
        fontSize: 15,
        fontWeight: "600",
        color: "#F1F5F9",
    },
    previewImage: {
        width: "100%",
        height: 240,
        backgroundColor: "#020617",
        borderRadius: 8,
    },
    statsBlock: {
        backgroundColor: "#1E293B",
        borderRadius: 8,
        padding: 10,
        gap: 4,
    },
    statText: {
        fontSize: 12,
        color: "#94A3B8",
    },
    savedBox: {
        backgroundColor: "rgba(16,185,129,0.1)",
        borderWidth: 1,
        borderColor: "rgba(16,185,129,0.3)",
        borderRadius: 10,
        padding: 12,
        gap: 4,
    },
    savedTitle: {
        fontSize: 13,
        fontWeight: "600",
        color: "#4ADE80",
    },
    savedDetail: {
        fontSize: 12,
        color: "#94A3B8",
    },
    errorBox: {
        backgroundColor: "#1C0A0A",
        borderWidth: 1,
        borderColor: "#7F1D1D",
        borderRadius: 10,
        padding: 12,
    },
    errorText: {
        fontSize: 13,
        color: "#FCA5A5",
        lineHeight: 19,
    },
});
