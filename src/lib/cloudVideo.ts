import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';

const VIDEO_CACHE_NAME = 'umr-cloud-videos-v1';
const CHUNK_BYTE_SIZE = 245760; // 240 KiB binary (divisible by 3 -> ~327 KB base64)
const MAX_CLOUD_BYTES = 9.5 * 1024 * 1024; // ~40 chunks max (within 45-chunk security rule limit)
const MAX_RAW_INPUT_BYTES = 35 * 1024 * 1024;

type AllowedVideoMime = 'video/mp4' | 'video/webm' | 'video/quicktime';

const objectUrlCache = new Map<string, string>();
const inFlightVideoLoads = new Map<string, Promise<string>>();

function normalizeVideoMime(file: File): AllowedVideoMime {
  const raw = (file.type || '').toLowerCase().split(';')[0].trim();
  if (raw === 'video/mp4' || raw === 'video/webm' || raw === 'video/quicktime') {
    return raw;
  }
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.webm')) return 'video/webm';
  if (lowerName.endsWith('.mov')) return 'video/quicktime';
  return 'video/mp4';
}

function uint8ToBase64(bytes: Uint8Array): string {
  const sliceSize = 16384;
  let binary = '';
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const sub = bytes.subarray(i, Math.min(i + sliceSize, bytes.length));
    let chunk = '';
    for (let j = 0; j < sub.length; j++) {
      chunk += String.fromCharCode(sub[j]);
    }
    binary += chunk;
  }
  return btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function cacheBlobLocally(videoId: string, blob: Blob): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(VIDEO_CACHE_NAME);
    const headers = new Headers({
      'Content-Type': blob.type || 'video/mp4',
      'Content-Length': String(blob.size),
    });
    await cache.put(`/_umr_cloudvideo/${videoId}`, new Response(blob, { headers }));
  } catch {
    // ignore storage quota errors
  }
}

async function readCachedBlobLocally(videoId: string): Promise<Blob | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(VIDEO_CACHE_NAME);
    const match = await cache.match(`/_umr_cloudvideo/${videoId}`);
    if (!match) return null;
    return await match.blob();
  } catch {
    return null;
  }
}

async function compressVideoInBrowser(
  file: File,
  onProgress?: (pct: number, label: string) => void
): Promise<{ blob: Blob; mimeType: AllowedVideoMime }> {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('Selected video is over 9.5 MB. Please choose a shorter clip (under 9.5 MB).');
  }

  const candidateTypes: Array<{ recorderMime: string; storedMime: AllowedVideoMime }> = [
    { recorderMime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', storedMime: 'video/mp4' },
    { recorderMime: 'video/mp4', storedMime: 'video/mp4' },
    { recorderMime: 'video/webm;codecs=vp8,opus', storedMime: 'video/webm' },
    { recorderMime: 'video/webm', storedMime: 'video/webm' },
  ];
  const chosen = candidateTypes.find((c) => MediaRecorder.isTypeSupported(c.recorderMime));
  if (!chosen) {
    throw new Error('Selected video is over 9.5 MB. Please upload a clip under 9.5 MB (MP4/WebM).');
  }

  const srcUrl = URL.createObjectURL(file);
  const videoEl = document.createElement('video');
  videoEl.src = srcUrl;
  videoEl.muted = false;
  videoEl.playsInline = true;
  videoEl.preload = 'auto';

  try {
    await new Promise<void>((resolve, reject) => {
      videoEl.onloadedmetadata = () => resolve();
      videoEl.onerror = () => reject(new Error('Could not read selected video file.'));
    });

    const maxEdge = 720;
    const vw = videoEl.videoWidth || 720;
    const vh = videoEl.videoHeight || 1280;
    const scale = Math.min(1, maxEdge / Math.max(vw, vh));
    const width = Math.max(2, Math.round((vw * scale) / 2) * 2);
    const height = Math.max(2, Math.round((vh * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Video optimization canvas unavailable.');

    const stream = canvas.captureStream(24);
    try {
      const videoStream = (
        videoEl as HTMLVideoElement & { captureStream?: () => MediaStream }
      ).captureStream?.();
      const audioTrack = videoStream?.getAudioTracks()?.[0];
      if (audioTrack) {
        stream.addTrack(audioTrack);
      }
    } catch {
      // proceed without audio track if browser restricts captureStream audio
    }

    const duration = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 15;
    const targetBitrate = Math.min(1_200_000, Math.max(380_000, Math.floor((7_200_000 * 8) / duration)));

    const recorder = new MediaRecorder(stream, {
      mimeType: chosen.recorderMime,
      videoBitsPerSecond: targetBitrate,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const recordedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: chosen.storedMime }));
      recorder.onerror = () => reject(new Error('Video compression failed.'));
    });

    let rafId = 0;
    const drawFrame = () => {
      if (!videoEl.paused && !videoEl.ended) {
        ctx.drawImage(videoEl, 0, 0, width, height);
        const pct = Math.min(45, Math.round((videoEl.currentTime / duration) * 45));
        onProgress?.(pct, `Optimizing video for permanent cloud (${pct}%)...`);
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    recorder.start(250);
    await videoEl.play();
    drawFrame();

    await new Promise<void>((resolve) => {
      videoEl.onended = () => resolve();
    });
    cancelAnimationFrame(rafId);
    ctx.drawImage(videoEl, 0, 0, width, height);
    recorder.stop();

    const compressed = await recordedPromise;
    return { blob: compressed, mimeType: chosen.storedMime };
  } finally {
    videoEl.pause();
    URL.revokeObjectURL(srcUrl);
  }
}

export async function uploadCloudVideo(
  file: File,
  videoId: string,
  onProgress?: (pct: number, message: string) => void
): Promise<string> {
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(videoId)) {
    throw new Error('Invalid cloud video identifier.');
  }
  if (file.size > MAX_RAW_INPUT_BYTES) {
    throw new Error('Video is larger than 35 MB. Please trim it or paste a YouTube / MP4 link.');
  }

  let mimeType = normalizeVideoMime(file);
  let uploadBlob: Blob = file;

  if (file.size > MAX_CLOUD_BYTES) {
    onProgress?.(5, 'Optimizing video size for permanent cloud...');
    const optimized = await compressVideoInBrowser(file, onProgress);
    uploadBlob = optimized.blob;
    mimeType = optimized.mimeType;
  }

  if (uploadBlob.size <= 0 || uploadBlob.size > MAX_CLOUD_BYTES) {
    throw new Error(
      'Video still exceeds 9.5 MB cloud limit. Please use a shorter clip or paste a YouTube link.'
    );
  }

  const buffer = await uploadBlob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const totalChunks = Math.ceil(bytes.length / CHUNK_BYTE_SIZE);

  onProgress?.(50, 'Creating cloud video record...');
  await setDoc(doc(db, 'video_assets', videoId), {
    mimeType,
    totalChunks,
    byteLength: bytes.length,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Upload chunks in batches of 4 (~1.3 MB per batch) to stay well below Firestore write batch limits
  const batchSize = 4;
  for (let start = 0; start < totalChunks; start += batchSize) {
    const batch = writeBatch(db);
    const end = Math.min(totalChunks, start + batchSize);
    for (let idx = start; idx < end; idx++) {
      const byteStart = idx * CHUNK_BYTE_SIZE;
      const byteEnd = Math.min(bytes.length, byteStart + CHUNK_BYTE_SIZE);
      const chunkB64 = uint8ToBase64(bytes.subarray(byteStart, byteEnd));
      const chunkId = String(idx).padStart(4, '0');
      batch.set(doc(db, 'video_assets', videoId, 'chunks', chunkId), {
        index: idx,
        data: chunkB64,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    const pct = 50 + Math.round((end / totalChunks) * 50);
    onProgress?.(pct, `Saving permanently to cloud (${pct}%)...`);
  }

  // Warm local cache immediately so preview & replay require zero extra reads
  await cacheBlobLocally(videoId, uploadBlob);
  const objectUrl = URL.createObjectURL(uploadBlob);
  const existing = objectUrlCache.get(videoId);
  if (existing) {
    URL.revokeObjectURL(existing);
  }
  objectUrlCache.set(videoId, objectUrl);

  return `cloudvideo:${videoId}`;
}

export async function loadCloudVideoObjectUrl(videoRef: string): Promise<string> {
  if (!videoRef.startsWith('cloudvideo:')) {
    return videoRef;
  }
  const videoId = videoRef.slice(11).trim();
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(videoId)) {
    throw new Error('Invalid cloud video reference.');
  }

  const cachedObj = objectUrlCache.get(videoId);
  if (cachedObj) return cachedObj;

  const existingPromise = inFlightVideoLoads.get(videoId);
  if (existingPromise) return existingPromise;

  const loader = (async () => {
    const diskCachedBlob = await readCachedBlobLocally(videoId);
    if (diskCachedBlob && diskCachedBlob.size > 0) {
      const objUrl = URL.createObjectURL(diskCachedBlob);
      objectUrlCache.set(videoId, objUrl);
      return objUrl;
    }

    const metaSnap = await getDoc(doc(db, 'video_assets', videoId));
    if (!metaSnap.exists()) {
      throw new Error('Cloud video not found.');
    }
    const meta = metaSnap.data() as {
      mimeType?: string;
      totalChunks?: number;
    };

    const chunksSnap = await getDocs(
      query(
        collection(db, 'video_assets', videoId, 'chunks'),
        orderBy('index', 'asc'),
        limit(48)
      )
    );
    if (chunksSnap.empty) {
      throw new Error('Cloud video chunks missing.');
    }

    const sortedDocs = chunksSnap.docs
      .map((d) => d.data() as { index: number; data: string })
      .sort((a, b) => a.index - b.index);

    if (meta.totalChunks && sortedDocs.length < meta.totalChunks) {
      throw new Error('Cloud video upload is incomplete.');
    }

    const parts = sortedDocs.map((c) => base64ToUint8(c.data));
    const blob = new Blob(parts, { type: meta.mimeType || 'video/mp4' });
    await cacheBlobLocally(videoId, blob);

    const objUrl = URL.createObjectURL(blob);
    objectUrlCache.set(videoId, objUrl);
    return objUrl;
  })();

  inFlightVideoLoads.set(videoId, loader);
  try {
    return await loader;
  } finally {
    inFlightVideoLoads.delete(videoId);
  }
}
