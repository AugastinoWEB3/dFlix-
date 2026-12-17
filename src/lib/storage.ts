import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  type UploadTask,
} from 'firebase/storage';
import { storage } from './firebase';

export type UploadKind = 'image' | 'video' | 'subtitle';

export interface UploadValidationResult {
  valid: boolean;
  error?: string;
}

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']);
const VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime', 'application/x-mpegURL']);
const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB resumable upload ceiling
const MAX_SUBTITLE_BYTES = 2 * 1024 * 1024; // 2 MB

export function validateUploadFile(file: File, kind: UploadKind): UploadValidationResult {
  if (!file) return { valid: false, error: 'No file selected.' };
  if (kind === 'image') {
    if (!IMAGE_TYPES.has(file.type)) {
      return { valid: false, error: 'Unsupported image format. Please use JPG, PNG, WebP, or AVIF.' };
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return { valid: false, error: 'Image exceeds 15 MB limit. Please compress or use an image URL.' };
    }
  } else if (kind === 'video') {
    if (!VIDEO_TYPES.has(file.type) && !file.name.toLowerCase().endsWith('.mp4') && !file.name.toLowerCase().endsWith('.webm')) {
      return { valid: false, error: 'Unsupported video format. Please upload MP4, WebM, MOV, or provide an HLS (.m3u8) streaming URL.' };
    }
    if (file.size > MAX_VIDEO_BYTES) {
      return { valid: false, error: 'File exceeds 2 GB browser upload limit. For larger master files, connect a dedicated video streaming provider URL.' };
    }
  } else if (kind === 'subtitle') {
    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.vtt') && !ext.endsWith('.srt')) {
      return { valid: false, error: 'Subtitle files must be WebVTT (.vtt) or SubRip (.srt).' };
    }
    if (file.size > MAX_SUBTITLE_BYTES) {
      return { valid: false, error: 'Subtitle file exceeds 2 MB limit.' };
    }
  }
  return { valid: true };
}

export interface ResumableUploadHandle {
  task: UploadTask;
  promise: Promise<string>;
  pause: () => boolean;
  resume: () => boolean;
  cancel: () => boolean;
}

export function startResumableUpload(
  file: File,
  folder: string,
  kind: UploadKind,
  onProgress: (percent: number, state: 'running' | 'paused' | 'success' | 'error' | 'canceled') => void
): ResumableUploadHandle {
  const check = validateUploadFile(file, kind);
  if (!check.valid) {
    throw new Error(check.error);
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const path = `dflix/${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;
  const storageRef = ref(storage, path);
  const task = uploadBytesResumable(storageRef, file, {
    contentType: file.type || (kind === 'subtitle' ? 'text/vtt' : undefined),
  });

  const promise = new Promise<string>((resolve, reject) => {
    task.on(
      'state_changed',
      (snap) => {
        const pct = snap.totalBytes > 0 ? Math.round((snap.bytesTransferred / snap.totalBytes) * 100) : 0;
        const st = snap.state === 'paused' ? 'paused' : 'running';
        onProgress(pct, st);
      },
      (err) => {
        if (err.code === 'storage/canceled') {
          onProgress(0, 'canceled');
          reject(new Error('Upload canceled.'));
          return;
        }
        onProgress(0, 'error');
        if (err.code === 'storage/unauthorized' || err.code === 'storage/unknown') {
          reject(
            new Error(
              'Firebase Storage bucket requires Storage rules / CORS configuration in the Firebase Console. You can paste a direct streaming or CDN URL right below instead.'
            )
          );
          return;
        }
        reject(new Error(err.message || 'Upload failed. Please retry or paste a direct URL.'));
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          onProgress(100, 'success');
          resolve(url);
        } catch (err) {
          onProgress(0, 'error');
          reject(err instanceof Error ? err : new Error('Failed to retrieve download URL.'));
        }
      }
    );
  });

  return {
    task,
    promise,
    pause: () => task.pause(),
    resume: () => task.resume(),
    cancel: () => task.cancel(),
  };
}
