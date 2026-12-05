/**
 * Dedicated Web Worker for off-main-thread JSON serialization + Gzip V3 compression & decompression.
 */
import { decompressAnyString, gzipCompressToBase64V3 } from '../utils/compressionCore';

interface CompressionWorkerRequest {
    id: number;
    action: 'compress' | 'decompress' | 'serializeAndCompress';
    payload: any;
}

interface CompressionWorkerResponse {
    id: number;
    ok: boolean;
    result?: string;
    error?: string;
}

const stripLogoReplacer = (key: string, value: unknown) => (key === 'logo' ? undefined : value);

self.onmessage = async (event: MessageEvent<CompressionWorkerRequest>) => {
    const { id, action, payload } = event.data;
    try {
        let result: string;
        if (action === 'compress') {
            result = await gzipCompressToBase64V3(payload);
        } else if (action === 'serializeAndCompress') {
            const rawJson = JSON.stringify(payload, stripLogoReplacer);
            result = await gzipCompressToBase64V3(rawJson);
        } else {
            result = await decompressAnyString(payload);
        }

        const response: CompressionWorkerResponse = { id, ok: true, result };
        self.postMessage(response);
    } catch (err) {
        const response: CompressionWorkerResponse = {
            id,
            ok: false,
            error: err instanceof Error ? err.message : String(err)
        };
        self.postMessage(response);
    }
};
