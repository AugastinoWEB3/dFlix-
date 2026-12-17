import React, { useRef, useState } from 'react';
import { Upload, Pause, Play, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { startResumableUpload, type ResumableUploadHandle, type UploadKind } from '../lib/storage';
import { safeUrl } from '../lib/sanitize';

interface MediaUploadFieldProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  kind: UploadKind;
  folder: string;
  placeholder?: string;
  helperText?: string;
  previewAspect?: 'poster' | 'landscape' | 'none';
}

export const MediaUploadField: React.FC<MediaUploadFieldProps> = ({
  label,
  value,
  onChange,
  kind,
  folder,
  placeholder,
  helperText,
  previewAspect = 'none',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const handleRef = useRef<ResumableUploadHandle | null>(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<'idle' | 'running' | 'paused' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const accept =
    kind === 'image'
      ? 'image/jpeg,image/png,image/webp,image/avif,image/gif'
      : kind === 'video'
        ? 'video/mp4,video/webm,video/ogg,video/quicktime,.m3u8'
        : '.vtt,.srt';

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setProgress(0);
    setStatus('running');
    try {
      const upload = startResumableUpload(file, folder, kind, (pct, st) => {
        setProgress(pct);
        if (st === 'canceled') {
          setStatus('idle');
        } else {
          setStatus(st);
        }
      });
      handleRef.current = upload;
      const downloadUrl = await upload.promise;
      onChange(downloadUrl);
      setStatus('success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      if (msg !== 'Upload canceled.') {
        setErrorMsg(msg);
        setStatus('error');
      }
    } finally {
      handleRef.current = null;
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const validPreview = kind === 'image' && previewAspect !== 'none' ? safeUrl(value) : '';

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-[#081F16] dark:text-[#FFFFFF]">
        {label}
      </label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (status === 'success') setStatus('idle');
          }}
          placeholder={placeholder || (kind === 'video' ? 'https://.../stream.mp4 or .m3u8' : 'https://... or /src/assets/...')}
          className="flex-1 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#081F16] dark:text-white focus:border-[#FF7A00] focus:outline-none"
        />
        <input ref={inputRef} type="file" accept={accept} onChange={(e) => void handleFile(e)} className="hidden" />
        <button
          type="button"
          disabled={status === 'running' || status === 'paused'}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#202020] hover:border-[#FF7A00] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
        >
          <Upload className="w-3.5 h-3.5 text-[#FF7A00]" />
          Upload
        </button>
      </div>

      {(status === 'running' || status === 'paused') && (
        <div className="p-2.5 rounded-lg bg-[#F4F6F5] dark:bg-[#0B0B0B] border border-[#DDE4E0] dark:border-[#2A2A2A] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono tabular-nums text-[#FF7A00] font-semibold">
              {status === 'paused' ? `Paused · ${progress}%` : `Uploading · ${progress}%`}
            </span>
            <div className="flex items-center gap-1">
              {status === 'running' ? (
                <button
                  type="button"
                  onClick={() => handleRef.current?.pause()}
                  className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
                  aria-label="Pause upload"
                >
                  <Pause className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleRef.current?.resume()}
                  className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
                  aria-label="Resume upload"
                >
                  <Play className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => handleRef.current?.cancel()}
                className="p-1 rounded hover:bg-red-500/20 text-red-500"
                aria-label="Cancel upload"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#DDE4E0] dark:bg-[#2A2A2A] overflow-hidden">
            <div className="h-full bg-[#FF7A00] transition-all duration-150" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      {status === 'success' && (
        <p className="inline-flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Upload complete and URL saved.
        </p>
      )}

      {errorMsg && (
        <p className="flex items-start gap-1.5 text-xs text-red-600 dark:text-red-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </p>
      )}

      {helperText && !errorMsg && (
        <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">{helperText}</p>
      )}

      {validPreview && (
        <div
          className={`mt-2 overflow-hidden rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#081F16] dark:bg-[#111111] ${
            previewAspect === 'poster' ? 'w-20 aspect-[3/4]' : 'w-44 aspect-video'
          }`}
        >
          <img
            src={validPreview}
            alt={label}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      )}
    </div>
  );
};
