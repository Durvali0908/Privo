/**
 * src/lib/api.ts
 *
 * PURPOSE
 * -------
 * Centralised HTTP client for all communication between the
 * React Native app and the FastAPI backend on the laptop.
 *
 * Every network call the app makes goes through this file.
 * No component or hook ever calls axios or fetch directly.
 *
 * ─────────────────────────────────────────────────────────────────
 * WHY AXIOS INSTEAD OF fetch()
 * ─────────────────────────────────────────────────────────────────
 * fetch() works in React Native but has known inconsistencies
 * with multipart/form-data on Android — specifically around
 * how the Content-Type boundary is set and how file blobs are
 * serialised. Axios handles this correctly and consistently
 * across Android versions.
 *
 * axios is already installed: package.json → "axios": "^1.20.0"
 *
 * ─────────────────────────────────────────────────────────────────
 * IMAGE FORMAT — WHY { uri, name, type } AND NOT File
 * ─────────────────────────────────────────────────────────────────
 * In a browser, expo-image-picker would give a File object.
 * In React Native, expo-image-picker gives an asset object:
 *   { uri: "file:///...", fileName: "photo.jpg", mimeType: "image/jpeg" }
 *
 * FormData in React Native accepts { uri, name, type } for file fields.
 * This is the React Native multipart file upload pattern.
 * The FastAPI backend receives it identically to a browser File upload.
 *
 * ─────────────────────────────────────────────────────────────────
 * CONNECTION
 * ─────────────────────────────────────────────────────────────────
 * URL comes from constants.ts → ENDPOINTS.ANALYZE
 * To switch USB ↔ WiFi ↔ cloud: change API_BASE_URL in constants.ts
 *
 * USB (current): adb reverse tcp:8000 tcp:8000
 *   phone → USB → laptop:8000 → FastAPI
 *
 * ─────────────────────────────────────────────────────────────────
 * HOW THIS FILE COMMUNICATES WITH OTHER MODULES
 * ─────────────────────────────────────────────────────────────────
 * Imports from:
 *   src/lib/constants.ts → ENDPOINTS, REQUEST_TIMEOUT_MS
 *   src/types/analysis.ts → AnalysisResponse, FastAPIError, ErrorCode
 *
 * Imported by:
 *   src/features/upload/useUpload.ts → calls analyzeImage()
 *
 * Future callers (added as backend weeks complete):
 *   src/features/session/useSession.ts → getSessionStatus()
 *   src/features/protection/useProtection.ts → applyProtection()
 *   src/features/gallery/useGallery.ts → getGallery()
 *
 * FUTURE API FUNCTIONS (do not add until backend week arrives)
 * ─────────────────────────────────────────────────────────────────
 * Week 5+: getSessionStatus(sessionId: string)
 *   GET /api/v1/session/{sessionId}/status
 *
 * Week 7+: applyProtection(sessionId: string, regions: ProtectionRegion[])
 *   POST /api/v1/session/{sessionId}/protect
 *
 * Week 9+: getGallery()
 *   GET /api/v1/gallery
 */

import axios, { AxiosError } from "axios";
// axios: HTTP client library
// AxiosError: typed error class for axios failures —
//   has .response (server replied), .request (no reply), .message (setup error)

import {
    ENDPOINT_PATHS,
    REQUEST_TIMEOUT_MS,
} from "./constants";
import {
    getApiBaseUrl,
    normalizeServerUrl,
} from "./serverConfig";

import type {
    AnalysisResponse,
    FastAPIError,
    ErrorCode,
} from "../types/analysis";
// import type: erased at compile time, zero runtime cost.
// These are only used for type annotations in this file.


// ─────────────────────────────────────────────────────────────────
// IMAGE ASSET TYPE
// The shape expo-image-picker returns for a selected image.
// ─────────────────────────────────────────────────────────────────

/**
 * Represents a selected image from expo-image-picker.
 *
 * expo-image-picker returns ImagePickerAsset objects with these fields.
 * We only use what we need for the upload — uri, fileName, mimeType.
 *
 * WHY NOT IMPORT ImagePickerAsset FROM expo-image-picker?
 * --------------------------------------------------------
 * Importing from expo-image-picker here would couple api.ts to Expo.
 * If the image source ever changes (camera capture, share intent, etc.),
 * a different source might produce a different asset shape.
 *
 * Using our own UploadableImage interface keeps api.ts source-agnostic.
 * useUpload.ts maps any image source to this shape before calling api.ts.
 * api.ts never knows or cares where the image came from.
 *
 * FUTURE EXTENSIBILITY
 * --------------------
 * On-device processing (Phase 2) may produce images differently.
 * As long as the caller provides { uri, name, type }, api.ts works.
 */
export interface UploadableImage {
    /** File URI from expo-image-picker or expo-camera. */
    uri: string;
    // Example: "file:///data/user/0/host.exp.exponent/cache/ImagePicker/photo.jpg"
    // React Native FormData uses this URI to read the file bytes.

    /** Original filename. Used as the multipart field filename. */
    name: string;
    // Example: "photo.jpg"
    // Sent to FastAPI as the filename in the multipart form field.
    // FastAPI reads this as UploadFile.filename.

    /** MIME type of the image. */
    type: string;
    // Example: "image/jpeg"
    // Sent as the Content-Type of the file part in multipart form.
}


// ─────────────────────────────────────────────────────────────────
// CUSTOM ERROR CLASS
// ─────────────────────────────────────────────────────────────────

/**
 * Typed error thrown by all api.ts functions on failure.
 *
 * WHY A CUSTOM ERROR CLASS?
 * --------------------------
 * axios throws AxiosError on failure — it has .response, .request,
 * and .message but no Privo-specific fields.
 *
 * PrivoApiError carries structured information from the backend:
 *   error.code    → "FILE_TOO_LARGE" (switch in UI for specific guidance)
 *   error.message → "File is 45 MB..." (display to user)
 *   error.status  → 400 / 500 / 0 (0 = network failure)
 *
 * HOW useUpload.ts CATCHES THIS
 * ------------------------------
 * try {
 *   const result = await analyzeImage(asset)
 * } catch (err) {
 *   if (err instanceof PrivoApiError) {
 *     setError(err.message)   // show to user
 *   }
 * }
 *
 * instanceof PrivoApiError distinguishes structured API errors
 * from unexpected JavaScript errors caught in the same block.
 */
const CONNECTION_TEST_TIMEOUT_MS = 5_000;

export class PrivoApiError extends Error {
    public readonly status: number;
    public readonly code: ErrorCode | (string & {});
    public readonly detail: string | null;

    constructor(
        status: number,
        code: ErrorCode | (string & {}),
        message: string,
        detail: string | null = null
    ) {
        super(message);
        this.name = "PrivoApiError";
        this.status = status;
        this.code = code;
        this.detail = detail;

        // Fix prototype chain for instanceof checks in TypeScript.
        // Required when extending built-in classes like Error.
        // Without this, `err instanceof PrivoApiError` can return false.
        Object.setPrototypeOf(this, PrivoApiError.prototype);
    }
}


// ─────────────────────────────────────────────────────────────────
// AXIOS INSTANCE
// Shared instance with default config applied to every request.
// ─────────────────────────────────────────────────────────────────

/**
 * Configured axios instance used for all Privo API calls.
 *
 * WHY A SHARED INSTANCE AND NOT axios.post() DIRECTLY?
 * -----------------------------------------------------
 * A shared instance with defaults means:
 * - Timeout is set once, applied everywhere
 * - Future: auth headers added here, applied to all requests
 * - Future: request interceptor for logging added once
 * - Future: response interceptor for token refresh added once
 *
 * All future API functions use this instance, not bare axios.
 */
const apiClient = axios.create({
    timeout: REQUEST_TIMEOUT_MS,
    // If the server takes longer than REQUEST_TIMEOUT_MS (30 seconds),
    // axios throws an AxiosError with code "ECONNABORTED".
    // handleAxiosError() catches this and produces a user-friendly message.

    headers: {
        Accept: "application/json",
        // Tell the server we expect JSON back.
        // Do NOT set Content-Type here — axios sets it automatically
        // per request based on the request body type.
        // For FormData uploads, axios sets:
        //   Content-Type: multipart/form-data; boundary=----...
        // Setting it here would override that and break file uploads.
    },
});


// ─────────────────────────────────────────────────────────────────
// INTERNAL HELPERS
// ─────────────────────────────────────────────────────────────────

/**
 * Converts an AxiosError into a PrivoApiError.
 *
 * THREE AXIOS ERROR CASES
 * -----------------------
 * Case 1 — Server responded with an error status (4xx, 5xx):
 *   error.response is set.
 *   We parse the FastAPI error body: { "detail": { error_code, message } }
 *   and extract the structured fields.
 *
 * Case 2 — Request was made but no response received:
 *   error.request is set, error.response is undefined.
 *   Network failure — FastAPI is not running, USB tunnel not set up,
 *   or WiFi is disconnected.
 *
 * Case 3 — Request setup failed before sending:
 *   Neither error.response nor error.request is set.
 *   Configuration error — malformed URL, invalid FormData, etc.
 *
 * WHY Promise<never>?
 * -------------------
 * This function always throws — it never returns normally.
 * Promise<never> tells TypeScript that execution never continues
 * past a call to this function. No `return` needed after the call.
 */
const BASE64_CHARS =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/**
 * Pure TypeScript ArrayBuffer → base64 encoder (no Node `Buffer`, Hermes-safe).
 */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    const len = bytes.length;
    if (len === 0) return "";

    const chunks: string[] = [];
    for (let i = 0; i < len; i += 3) {
        const b0 = bytes[i];
        const hasB1 = i + 1 < len;
        const hasB2 = i + 2 < len;
        const b1 = hasB1 ? bytes[i + 1] : 0;
        const b2 = hasB2 ? bytes[i + 2] : 0;

        const triple = (b0 << 16) | (b1 << 8) | b2;
        chunks.push(
            BASE64_CHARS[(triple >> 18) & 0x3f] +
            BASE64_CHARS[(triple >> 12) & 0x3f] +
            (hasB1 ? BASE64_CHARS[(triple >> 6) & 0x3f] : "=") +
            (hasB2 ? BASE64_CHARS[triple & 0x3f] : "=")
        );
    }
    return chunks.join("");
}

function decodeUtf8(bytes: Uint8Array): string {
    if (typeof TextDecoder !== "undefined") {
        return new TextDecoder("utf-8").decode(bytes);
    }

    let out = "";
    let i = 0;
    while (i < bytes.length) {
        const b0 = bytes[i++];
        if (b0 < 0x80) {
            out += String.fromCharCode(b0);
        } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
            const b1 = bytes[i++];
            out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
        } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
            const b1 = bytes[i++];
            const b2 = bytes[i++];
            out += String.fromCharCode(
                ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f)
            );
        } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
            const b1 = bytes[i++];
            const b2 = bytes[i++];
            const b3 = bytes[i++];
            const cp =
                ((b0 & 0x07) << 18) |
                ((b1 & 0x3f) << 12) |
                ((b2 & 0x3f) << 6) |
                (b3 & 0x3f);
            const offset = cp - 0x10000;
            out += String.fromCharCode(
                0xd800 + (offset >> 10),
                0xdc00 + (offset & 0x3ff)
            );
        } else {
            out += "\ufffd";
        }
    }
    return out;
}

function parseErrorPayload(data: unknown): FastAPIError | null {
    if (!data) return null;

    if (data instanceof ArrayBuffer) {
        try {
            return JSON.parse(decodeUtf8(new Uint8Array(data))) as FastAPIError;
        } catch {
            return null;
        }
    }

    if (ArrayBuffer.isView(data)) {
        try {
            const view = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
            return JSON.parse(decodeUtf8(view)) as FastAPIError;
        } catch {
            return null;
        }
    }

    if (typeof data === "string") {
        try {
            return JSON.parse(data) as FastAPIError;
        } catch {
            return null;
        }
    }

    if (typeof data === "object") {
        return data as FastAPIError;
    }

    return null;
}

async function resolveBaseUrl(baseUrlOverride?: string): Promise<string> {
    if (baseUrlOverride !== undefined) {
        const parsed = normalizeServerUrl(baseUrlOverride);
        if (!parsed.ok) {
            throw new PrivoApiError(0, "TRIGGER_ENGINE_ERROR", parsed.reason, null);
        }
        return parsed.url;
    }
    return getApiBaseUrl();
}

async function handleAxiosError(error: AxiosError, baseUrl: string): Promise<never> {
    // Case 1: Server replied with error status
    if (error.response) {
        const status = error.response.status;

        let code: ErrorCode | (string & {}) = "VALIDATION_FAILED";
        let message = "An unexpected error occurred. Please try again.";
        let detail: string | null = null;

        try {
            // FastAPI error shape: { "detail": { success, error_code, message, detail } }
            const body = parseErrorPayload(error.response.data);

            if (body?.detail && typeof body.detail === "object" && !Array.isArray(body.detail)) {
                code = body.detail.error_code ?? "VALIDATION_FAILED";
                message = body.detail.message ?? message;
                detail = body.detail.detail ?? null;
            }
        } catch {
            // Body could not be parsed as FastAPIError — use defaults above.
        }

        throw new PrivoApiError(status, code, message, detail);
    }

    // Case 2: No response received — network failure
    if (error.request) {
        // Check if this was a timeout
        if (error.code === "ECONNABORTED") {
            throw new PrivoApiError(
                0,
                "TRIGGER_ENGINE_ERROR",
                `The request to ${baseUrl} timed out. The server may be processing a large image. Please try again.`,
                null
            );
        }

        throw new PrivoApiError(
            0,
            "TRIGGER_ENGINE_ERROR",
            `Could not reach the Privo server at ${baseUrl}. Make sure the FastAPI backend is running and reachable from this device.`,
            null
        );
    }

    // Case 3: Request setup error
    throw new PrivoApiError(
        0,
        "TRIGGER_ENGINE_ERROR",
        "A request configuration error occurred. Please restart the app.",
        error.message ?? null
    );
}


// ─────────────────────────────────────────────────────────────────
// API FUNCTIONS
// ─────────────────────────────────────────────────────────────────

/**
 * Uploads an image to the Privo analysis pipeline.
 *
 * ENDPOINT
 * --------
 * POST /api/v1/analyze
 * Content-Type: multipart/form-data
 * Body field name: "file"   ← must match FastAPI parameter name exactly
 *
 * PARAMETERS
 * ----------
 * image : UploadableImage
 *   { uri, name, type } — produced by useUpload.ts from the
 *   expo-image-picker asset or expo-camera capture.
 *
 * RETURNS
 * -------
 * Promise<AnalysisResponse>
 *   Resolves with the full typed response on HTTP 200.
 *
 * THROWS
 * ------
 * PrivoApiError
 *   On any failure: validation error (400), server error (500),
 *   network failure (no response), or timeout.
 *
 * HOW FormData WORKS IN REACT NATIVE
 * ------------------------------------
 * React Native's FormData.append() accepts a special object format
 * for files — { uri, name, type } — not a File or Blob object.
 * axios serialises this using the React Native XMLHttpRequest bridge
 * which reads the file bytes from the local URI.
 *
 * The backend receives this identically to a browser file upload.
 * FastAPI's UploadFile.filename = image.name
 * FastAPI's UploadFile.content_type = image.type
 * FastAPI's await UploadFile.read() = the actual image bytes
 *
 * WHY NOT SET Content-Type MANUALLY?
 * ------------------------------------
 * axios sets Content-Type: multipart/form-data; boundary=----...
 * automatically when the body is FormData.
 * Setting it manually omits the boundary string and breaks parsing.
 * Never set Content-Type manually for FormData uploads.
 */
export async function analyzeImage(
    image: UploadableImage,
    baseUrlOverride?: string
): Promise<AnalysisResponse> {
    const baseUrl = await resolveBaseUrl(baseUrlOverride);
    const url = `${baseUrl}${ENDPOINT_PATHS.ANALYZE}`;

    const formData = new FormData();

    formData.append("file", {
        uri: image.uri,
        name: image.name,
        type: image.type,
    } as unknown as Blob);
    // `as unknown as Blob`: TypeScript's FormData type definition
    // expects a Blob or string. React Native's runtime FormData
    // accepts { uri, name, type } objects for file uploads.
    // This cast tells TypeScript to trust us — the runtime handles it.
    // This is the standard React Native multipart upload pattern.

    try {
        const response = await apiClient.post<AnalysisResponse>(
            url,
            formData,
            // No Content-Type header — axios sets it automatically for FormData.
        );

        return response.data;
        // response.data: axios automatically parses the JSON body.
        // Typed as AnalysisResponse via the generic: post<AnalysisResponse>()

    } catch (error) {
        if (axios.isAxiosError(error)) {
            // axios.isAxiosError: type guard that narrows error to AxiosError.
            // Only AxiosError has .response and .request fields.
            await handleAxiosError(error, baseUrl);
            // handleAxiosError always throws — execution never reaches here.
            // TypeScript knows this because of Promise<never> return type.
        }

        // Non-axios error (unexpected JavaScript error).
        // Should not happen in practice — defensive handling.
        throw new PrivoApiError(
            0,
            "TRIGGER_ENGINE_ERROR",
            "An unexpected error occurred. Please restart the app.",
            error instanceof Error ? error.message : null
        );
    }
}

export type ServerConnectionTestResult =
    | { ok: true; url: string; version: string | null }
    | { ok: false; reason: string };

/**
 * Tests connectivity to a candidate Privo backend URL without modifying
 * saved settings. Never throws.
 */
export async function testServerConnection(
    candidateUrl: string
): Promise<ServerConnectionTestResult> {
    const parsed = normalizeServerUrl(candidateUrl);
    if (!parsed.ok) {
        return { ok: false, reason: parsed.reason };
    }

    const url = parsed.url;
    try {
        const response = await apiClient.get<{ app?: unknown; version?: unknown }>(
            `${url}${ENDPOINT_PATHS.ROOT}`,
            { timeout: CONNECTION_TEST_TIMEOUT_MS }
        );

        if (response.status !== 200 || response.data?.app !== "Privo") {
            return {
                ok: false,
                reason: `The server at ${url} did not respond as a Privo backend.`,
            };
        }

        const version =
            typeof response.data.version === "string" ? response.data.version : null;

        return { ok: true, url, version };
    } catch (error) {
        if (axios.isAxiosError(error)) {
            if (error.response) {
                return {
                    ok: false,
                    reason: `Server at ${url} responded with HTTP ${error.response.status}.`,
                };
            }
            if (error.code === "ECONNABORTED") {
                return {
                    ok: false,
                    reason: `Connection to ${url} timed out after 5 seconds.`,
                };
            }
            return {
                ok: false,
                reason: `Could not reach ${url}. Check that the backend is running and reachable on your network.`,
            };
        }

        return {
            ok: false,
            reason: error instanceof Error ? error.message : "Connection test failed.",
        };
    }
}

export type FaceProtectionMode = "blur" | "pixelate" | "mask";
export type TextProtectionMode = "redact" | "blur";

/**
 * Mirrors `ProtectionRequest` in `backend/app/pipeline/export/final_image_builder.py`.
 */
export interface ProtectionRequestPayload {
    protect_faces?: boolean;
    face_mode?: FaceProtectionMode;
    protect_text?: boolean;
    text_mode?: TextProtectionMode;
    protect_documents?: boolean;
}

export interface ProtectionHeaders {
    facesProtected: number;
    textRegionsProtected: number;
    documentRegionsProtected: number;
    raw: Record<string, string>;
}

export interface ApplyProtectionResult {
    base64: string;
    contentType: string;
    headers: ProtectionHeaders;
}

function parseHeaderCount(value: unknown): number {
    if (typeof value !== "string") return 0;
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function normalizeResponseHeaders(headers: unknown): Record<string, string> {
    const normalized: Record<string, string> = {};
    if (!headers || typeof headers !== "object") return normalized;

    for (const [key, value] of Object.entries(headers as Record<string, unknown>)) {
        if (value !== undefined && value !== null) {
            normalized[key.toLowerCase()] = Array.isArray(value)
                ? value.join(", ")
                : String(value);
        }
    }
    return normalized;
}

/**
 * Applies requested protections to an active session image and returns
 * the protected image as base64 plus `X-Privo-*` metadata headers.
 */
export async function applyProtection(
    sessionId: string,
    options: ProtectionRequestPayload = {},
    baseUrlOverride?: string
): Promise<ApplyProtectionResult> {
    const baseUrl = await resolveBaseUrl(baseUrlOverride);
    const url = `${baseUrl}${ENDPOINT_PATHS.PROTECT(sessionId)}`;

    const payload: Required<ProtectionRequestPayload> = {
        protect_faces: options.protect_faces ?? true,
        face_mode: options.face_mode ?? "blur",
        protect_text: options.protect_text ?? false,
        text_mode: options.text_mode ?? "redact",
        protect_documents: options.protect_documents ?? true,
    };

    try {
        const response = await apiClient.post<ArrayBuffer>(url, payload, {
            responseType: "arraybuffer",
            headers: {
                "Content-Type": "application/json",
                Accept: "image/*, application/json",
            },
        });

        const rawHeaders = normalizeResponseHeaders(response.headers);
        const contentType = rawHeaders["content-type"] ?? "image/jpeg";

        let buffer: ArrayBuffer;
        if (response.data instanceof ArrayBuffer) {
            buffer = response.data;
        } else if (ArrayBuffer.isView(response.data)) {
            const view = response.data as ArrayBufferView;
            buffer = view.buffer.slice(
                view.byteOffset,
                view.byteOffset + view.byteLength
            ) as ArrayBuffer;
        } else {
            throw new PrivoApiError(
                500,
                "PROTECTION_FAILED",
                "The server returned an invalid protected image response."
            );
        }

        if (buffer.byteLength === 0) {
            throw new PrivoApiError(
                500,
                "PROTECTION_FAILED",
                "The server returned an empty protected image."
            );
        }

        return {
            base64: arrayBufferToBase64(buffer),
            contentType,
            headers: {
                facesProtected: parseHeaderCount(rawHeaders["x-privo-faces-protected"]),
                textRegionsProtected: parseHeaderCount(
                    rawHeaders["x-privo-text-regions-protected"]
                ),
                documentRegionsProtected: parseHeaderCount(
                    rawHeaders["x-privo-document-regions-protected"]
                ),
                raw: rawHeaders,
            },
        };
    } catch (error) {
        if (error instanceof PrivoApiError) {
            throw error;
        }
        if (axios.isAxiosError(error)) {
            await handleAxiosError(error, baseUrl);
        }
        throw new PrivoApiError(
            0,
            "PROTECTION_FAILED",
            "An unexpected error occurred while applying protection.",
            error instanceof Error ? error.message : null
        );
    }
}