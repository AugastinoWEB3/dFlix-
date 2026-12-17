import React, { useEffect, useRef, useState, useCallback } from 'react';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  RotateCcw,
  RotateCw,
  Settings,
  Subtitles,
  AlertCircle,
  RefreshCw,
  X,
  Loader2,
  AudioLines,
} from 'lucide-react';
import { formatSecondsClock, getYouTubeEmbedUrl, parseSubtitleTracks, safeUrl } from '../lib/sanitize';
import { useI18n } from '../i18n/i18nContext';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  title: string;
  subtitle?: string;
  subtitleTracksRaw?: string[];
  initialProgressSeconds?: number;
  autoPlay?: boolean;
  onSaveProgress?: (progressSeconds: number, durationSeconds: number, completed: boolean, deltaWatched: number) => void;
  onClose?: () => void;
  className?: string;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

interface WebkitFullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitFullscreenElement extends HTMLDivElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface WebkitFullscreenVideo extends HTMLVideoElement {
  webkitDisplayingFullscreen?: boolean;
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  src,
  poster,
  title,
  subtitle,
  subtitleTracksRaw = [],
  initialProgressSeconds = 0,
  autoPlay = true,
  onSaveProgress,
  onClose,
  className = '',
}) => {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastSavedTimeRef = useRef<number>(initialProgressSeconds);
  const lastSaveStampRef = useRef<number>(Date.now());
  const watchedDeltaRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);
  const resumedOnceRef = useRef<boolean>(false);

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(initialProgressSeconds);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [viewportFullscreen, setViewportFullscreen] = useState(false);
  const fullscreen = nativeFullscreen || viewportFullscreen;
  const [controlsVisible, setControlsVisible] = useState(true);
  const [activeMenu, setActiveMenu] = useState<'none' | 'speed' | 'subtitles' | 'audio'>('none');
  const [activeSubIndex, setActiveSubIndex] = useState<number>(-1);
  const [audioTracks, setAudioTracks] = useState<{ id: number; name: string }[]>([]);
  const [activeAudioId, setActiveAudioId] = useState<number>(0);
  const [resumeBanner, setResumeBanner] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const validSrc = safeUrl(src);
  const youtubeEmbed = getYouTubeEmbedUrl(validSrc);
  const tracks = parseSubtitleTracks(subtitleTracksRaw).filter((tr) => Boolean(tr.url));

  const flushProgress = useCallback(
    (forceCompleted = false) => {
      const video = videoRef.current;
      if (!video || !onSaveProgress) return;
      const cur = Math.floor(video.currentTime || 0);
      const dur = Math.floor(video.duration || 0);
      if (dur <= 0 && !forceCompleted) return;
      const delta = Math.round(watchedDeltaRef.current);
      if (!forceCompleted && Math.abs(cur - lastSavedTimeRef.current) < 4 && delta < 5) return;
      watchedDeltaRef.current = 0;
      lastSavedTimeRef.current = cur;
      lastSaveStampRef.current = Date.now();
      const done = forceCompleted || (dur > 30 && cur / dur >= 0.92);
      onSaveProgress(cur, dur, done, delta);
    },
    [onSaveProgress]
  );

  // Attach HLS or native source
  useEffect(() => {
    if (youtubeEmbed) {
      setBuffering(false);
      return;
    }
    const video = videoRef.current;
    if (!video || !validSrc) {
      setBuffering(false);
      if (!validSrc) setErrorMsg(t('detail.noVideoSource'));
      return;
    }

    setErrorMsg(null);
    setBuffering(true);
    resumedOnceRef.current = false;
    setAudioTracks([]);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const isHls = validSrc.toLowerCase().includes('.m3u8');

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
      });
      hlsRef.current = hls;
      hls.loadSource(validSrc);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (hls.audioTracks && hls.audioTracks.length > 0) {
          setAudioTracks(hls.audioTracks.map((at, idx) => ({ id: idx, name: at.name || at.lang || `Track ${idx + 1}` })));
          setActiveAudioId(hls.audioTrack);
        }
        if (autoPlay) {
          video.play().catch(() => setPlaying(false));
        }
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            setErrorMsg(t('player.error'));
            setBuffering(false);
          }
        }
      });
    } else {
      video.src = validSrc;
      video.load();
      if (autoPlay) {
        video.play().catch(() => setPlaying(false));
      }
    }

    return () => {
      flushProgress(false);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [validSrc, youtubeEmbed, autoPlay, retryNonce, t, flushProgress]);

  // Apply subtitle selection
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    for (let i = 0; i < video.textTracks.length; i++) {
      video.textTracks[i].mode = i === activeSubIndex ? 'showing' : 'hidden';
    }
  }, [activeSubIndex, tracks.length]);

  // Sync attribute for viewport fullscreen fallback (iOS Safari / restricted embeds)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (viewportFullscreen) {
      document.documentElement.setAttribute('data-dflix-player-fs', 'true');
    } else {
      document.documentElement.removeAttribute('data-dflix-player-fs');
    }
    return () => {
      document.documentElement.removeAttribute('data-dflix-player-fs');
    };
  }, [viewportFullscreen]);

  // Fullscreen change listener (standard + WebKit + iOS video fullscreen events)
  useEffect(() => {
    const syncFullscreenState = () => {
      const doc = document as WebkitFullscreenDocument;
      const fsEl = document.fullscreenElement || doc.webkitFullscreenElement;
      const containerActive = Boolean(
        fsEl && containerRef.current && (fsEl === containerRef.current || containerRef.current.contains(fsEl))
      );
      const vid = videoRef.current as WebkitFullscreenVideo | null;
      const isNative = Boolean(containerActive || vid?.webkitDisplayingFullscreen);
      setNativeFullscreen(isNative);
      if (isNative) {
        setViewportFullscreen(false);
      }
    };

    syncFullscreenState();
    document.addEventListener('fullscreenchange', syncFullscreenState);
    document.addEventListener('webkitfullscreenchange', syncFullscreenState);
    const vid = videoRef.current;
    if (vid) {
      vid.addEventListener('webkitbeginfullscreen', syncFullscreenState);
      vid.addEventListener('webkitendfullscreen', syncFullscreenState);
    }
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreenState);
      document.removeEventListener('webkitfullscreenchange', syncFullscreenState);
      if (vid) {
        vid.removeEventListener('webkitbeginfullscreen', syncFullscreenState);
        vid.removeEventListener('webkitendfullscreen', syncFullscreenState);
      }
    };
  }, [youtubeEmbed]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused && activeMenu === 'none') {
        setControlsVisible(false);
      }
    }, 3000);
  }, [activeMenu]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => undefined);
    } else {
      video.pause();
      flushProgress(false);
    }
    revealControls();
  }, [flushProgress, revealControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video) return;
      const next = Math.max(0, Math.min(video.duration || 0, video.currentTime + delta));
      video.currentTime = next;
      setCurrentTime(next);
      revealControls();
    },
    [revealControls]
  );

  const exitFullscreen = useCallback(() => {
    const doc = document as WebkitFullscreenDocument;
    const vid = videoRef.current as WebkitFullscreenVideo | null;
    setViewportFullscreen(false);
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      document.exitFullscreen().catch(() => undefined);
    } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
      Promise.resolve(doc.webkitExitFullscreen()).catch(() => undefined);
    } else if (vid?.webkitDisplayingFullscreen && typeof vid.webkitExitFullscreen === 'function') {
      vid.webkitExitFullscreen();
    }
    setActiveMenu('none');
    revealControls();
  }, [revealControls]);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current as WebkitFullscreenElement | null;
    if (!el) return;
    const doc = document as WebkitFullscreenDocument;
    const vid = videoRef.current as WebkitFullscreenVideo | null;
    const currentlyNative = Boolean(
      document.fullscreenElement || doc.webkitFullscreenElement || vid?.webkitDisplayingFullscreen
    );
    if (currentlyNative || viewportFullscreen) {
      exitFullscreen();
    } else if (typeof el.requestFullscreen === 'function') {
      el.requestFullscreen().catch(() => {
        setViewportFullscreen(true);
      });
    } else if (typeof el.webkitRequestFullscreen === 'function') {
      Promise.resolve(el.webkitRequestFullscreen()).catch(() => {
        setViewportFullscreen(true);
      });
    } else {
      setViewportFullscreen(true);
    }
  }, [exitFullscreen, viewportFullscreen]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (e.key === 'Escape' && viewportFullscreen) {
        e.preventDefault();
        exitFullscreen();
        return;
      }
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (youtubeEmbed) return;
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        seekBy(10);
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        seekBy(-10);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        const v = videoRef.current;
        if (v) {
          v.muted = !v.muted;
          setMuted(v.muted);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [exitFullscreen, seekBy, toggleFullscreen, togglePlay, viewportFullscreen, youtubeEmbed]);

  const fullscreenContainerClass = viewportFullscreen
    ? 'fixed inset-0 z-[9999] w-screen h-[100dvh] bg-black overflow-hidden select-none group rounded-none border-0'
    : nativeFullscreen
      ? 'relative w-full h-full max-w-none bg-black overflow-hidden select-none group rounded-none border-0'
      : `relative w-full aspect-video bg-[#04110C] dark:bg-[#0B0B0B] rounded-xl overflow-hidden select-none group border border-[#1B5138]/80 dark:border-[#2A2A2A] ${className}`;

  if (youtubeEmbed) {
    return (
      <div ref={containerRef} className={fullscreenContainerClass}>
        <iframe
          src={youtubeEmbed}
          title={title}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        />

        <div
          className={`absolute z-40 flex items-center gap-1.5 ${
            fullscreen
              ? 'top-[max(0.625rem,env(safe-area-inset-top))] right-[max(0.625rem,env(safe-area-inset-right))] sm:top-[max(1rem,env(safe-area-inset-top))] sm:right-[max(1rem,env(safe-area-inset-right))]'
              : 'top-2.5 right-2.5'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFullscreen();
            }}
            aria-label={fullscreen ? 'Exit Fullscreen' : t('player.fullscreen')}
            className="inline-flex items-center justify-center p-[5px] rounded-lg bg-black/75 hover:bg-[#FF7A00] text-white border border-white/15 backdrop-blur-sm shadow-md transition-colors"
          >
            {fullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (fullscreen) exitFullscreen();
                onClose();
              }}
              aria-label={t('action.close')}
              className="inline-flex items-center justify-center p-[5px] rounded-lg bg-black/75 text-white hover:bg-[#FF7A00] border border-white/15 backdrop-blur-sm shadow-md transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={revealControls}
      onMouseLeave={() => playing && activeMenu === 'none' && setControlsVisible(false)}
      className={fullscreenContainerClass}
    >
      <video
        ref={videoRef}
        poster={safeUrl(poster) || undefined}
        playsInline
        crossOrigin="anonymous"
        onClick={togglePlay}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setDuration(v.duration || 0);
          if (!resumedOnceRef.current && initialProgressSeconds > 5 && initialProgressSeconds < (v.duration || 0) - 10) {
            v.currentTime = initialProgressSeconds;
            setCurrentTime(initialProgressSeconds);
            resumedOnceRef.current = true;
            setResumeBanner(`${t('player.resumeFrom')} ${formatSecondsClock(initialProgressSeconds)}`);
            window.setTimeout(() => setResumeBanner(null), 3200);
          }
          setBuffering(false);
        }}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => {
          setPlaying(true);
          setBuffering(false);
          lastTickRef.current = Date.now();
        }}
        onPause={() => {
          setPlaying(false);
          flushProgress(false);
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrentTime(v.currentTime);
          if (v.buffered.length > 0) {
            setBufferedEnd(v.buffered.end(v.buffered.length - 1));
          }
          if (!v.paused && lastTickRef.current > 0) {
            const now = Date.now();
            const dt = (now - lastTickRef.current) / 1000;
            if (dt > 0 && dt < 5) watchedDeltaRef.current += dt;
            lastTickRef.current = now;
          }
          if (Date.now() - lastSaveStampRef.current >= 10000) {
            flushProgress(false);
          }
        }}
        onEnded={() => {
          setPlaying(false);
          setControlsVisible(true);
          flushProgress(true);
        }}
        onError={() => {
          setBuffering(false);
          setPlaying(false);
          setErrorMsg(t('player.error'));
        }}
        className="w-full h-full object-contain bg-black cursor-pointer"
      >
        {tracks.map((tr, i) => (
          <track
            key={`${tr.lang}-${i}`}
            kind="subtitles"
            src={tr.url}
            srcLang={tr.lang}
            label={tr.label}
          />
        ))}
      </video>

      {/* Top Gradient Header */}
      <div
        className={`absolute top-0 inset-x-0 px-4 bg-gradient-to-b from-black/80 via-black/35 to-transparent flex items-start justify-between gap-3 transition-opacity duration-200 ${
          fullscreen
            ? 'pt-[max(0.75rem,env(safe-area-inset-top))] pb-3'
            : 'py-3'
        } ${
          controlsVisible || !playing ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="min-w-0">
          <p className="font-display font-semibold text-white text-sm sm:text-base truncate">{title}</p>
          {subtitle && <p className="text-xs text-white/75 truncate">{subtitle}</p>}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={() => {
              if (fullscreen) exitFullscreen();
              flushProgress(false);
              onClose();
            }}
            aria-label={t('action.close')}
            className="p-2 rounded-full bg-black/50 text-white hover:bg-[#FF7A00] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Resume indicator */}
      {resumeBanner && (
        <div className="absolute top-14 start-4 px-3 py-1.5 rounded-lg bg-[#081F16]/90 dark:bg-[#181818]/95 border border-[#FF7A00]/60 text-xs text-white font-medium tabular-nums">
          {resumeBanner}
        </div>
      )}

      {/* Buffering Spinner */}
      {buffering && !errorMsg && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/30 pointer-events-none">
          <Loader2 className="w-10 h-10 text-[#FF7A00] animate-spin" />
          <span className="mt-2 text-xs text-white/85">{t('player.buffering')}</span>
        </div>
      )}

      {/* Error Recovery Overlay */}
      {errorMsg && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 bg-[#04110C]/95 dark:bg-[#0B0B0B]/95 text-center">
          <AlertCircle className="w-10 h-10 text-[#FF7A00] mb-3" />
          <p className="text-sm text-white max-w-md">{errorMsg}</p>
          {validSrc && (
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t('action.retry')}
            </button>
          )}
        </div>
      )}

      {/* Center Play Button when Paused */}
      {!playing && !buffering && !errorMsg && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label={t('action.play')}
          className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-[#FF7A00] hover:bg-[#E56D00] text-white flex items-center justify-center shadow-2xl transition-transform hover:scale-105"
        >
          <Play className="w-7 h-7 fill-current ms-1" />
        </button>
      )}

      {/* Bottom Controls Bar */}
      {!errorMsg && (
        <div
          className={`absolute bottom-0 inset-x-0 px-3 sm:px-4 pt-8 pb-3 bg-gradient-to-t from-black/90 via-black/55 to-transparent transition-opacity duration-200 ${
            controlsVisible || !playing ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {/* Scrubber Bar */}
          <div className="relative h-5 flex items-center cursor-pointer group/bar">
            <div className="w-full h-1 group-hover/bar:h-1.5 bg-white/25 rounded-full overflow-hidden transition-all">
              <div className="h-full bg-white/40 absolute top-1/2 -translate-y-1/2 left-0 rounded-full" style={{ width: `${bufPct}%`, height: '4px' }} />
              <div className="h-full bg-[#FF7A00] relative z-10" style={{ width: `${pct}%` }} />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.5}
              value={currentTime}
              aria-label="Seek timeline"
              onChange={(e) => {
                const next = Number(e.target.value);
                if (videoRef.current) videoRef.current.currentTime = next;
                setCurrentTime(next);
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
            />
          </div>

          <div className="mt-1 flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={playing ? t('action.pause') : t('action.play')}
                className="p-2 rounded-lg hover:bg-white/15 transition-colors"
              >
                {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
              </button>
              <button
                type="button"
                onClick={() => seekBy(-10)}
                aria-label={t('player.skipBack')}
                className="p-2 rounded-lg hover:bg-white/15 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => seekBy(10)}
                aria-label={t('player.skipForward')}
                className="p-2 rounded-lg hover:bg-white/15 transition-colors"
              >
                <RotateCw className="w-4 h-4" />
              </button>

              {/* Volume */}
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const v = videoRef.current;
                    if (!v) return;
                    v.muted = !muted;
                    setMuted(!muted);
                  }}
                  aria-label="Toggle mute"
                  className="p-2 rounded-lg hover:bg-white/15 transition-colors"
                >
                  {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  aria-label="Volume"
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setVolume(val);
                    setMuted(val === 0);
                    if (videoRef.current) {
                      videoRef.current.volume = val;
                      videoRef.current.muted = val === 0;
                    }
                  }}
                  className="w-16 accent-[#FF7A00] cursor-pointer"
                />
              </div>

              <span className="ms-1 font-mono text-xs tabular-nums text-white/90">
                {formatSecondsClock(currentTime)} / {formatSecondsClock(duration)}
              </span>
            </div>

            <div className="relative flex items-center gap-1">
              {/* Audio Tracks (when HLS provides multiple) */}
              {audioTracks.length > 1 && (
                <button
                  type="button"
                  onClick={() => setActiveMenu((m) => (m === 'audio' ? 'none' : 'audio'))}
                  aria-label={t('player.audio')}
                  className={`p-2 rounded-lg hover:bg-white/15 transition-colors ${
                    activeMenu === 'audio' ? 'text-[#FF7A00]' : ''
                  }`}
                >
                  <AudioLines className="w-4 h-4" />
                </button>
              )}

              {/* Subtitles */}
              <button
                type="button"
                onClick={() => setActiveMenu((m) => (m === 'subtitles' ? 'none' : 'subtitles'))}
                aria-label={t('player.subtitles')}
                className={`p-2 rounded-lg hover:bg-white/15 transition-colors ${
                  activeSubIndex >= 0 || activeMenu === 'subtitles' ? 'text-[#FF7A00]' : ''
                }`}
              >
                <Subtitles className="w-4 h-4" />
              </button>

              {/* Playback Speed */}
              <button
                type="button"
                onClick={() => setActiveMenu((m) => (m === 'speed' ? 'none' : 'speed'))}
                aria-label={t('player.speed')}
                className={`px-2 py-1.5 rounded-lg hover:bg-white/15 transition-colors font-mono text-xs tabular-nums flex items-center gap-1 ${
                  playbackRate !== 1 || activeMenu === 'speed' ? 'text-[#FF7A00]' : ''
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>{playbackRate}x</span>
              </button>

              {/* Fullscreen */}
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={t('player.fullscreen')}
                className="p-2 rounded-lg hover:bg-white/15 transition-colors"
              >
                {fullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>

              {/* Popover Menus */}
              {activeMenu === 'speed' && (
                <div className="absolute bottom-11 end-0 w-36 rounded-lg bg-[#081F16]/95 dark:bg-[#181818]/95 border border-[#1B5138] dark:border-[#2A2A2A] py-1 shadow-xl z-30">
                  <p className="px-3 py-1.5 text-[11px] font-semibold text-[#83A392] dark:text-[#B3B3B3]">{t('player.speed')}</p>
                  {SPEED_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => {
                        setPlaybackRate(sp);
                        if (videoRef.current) videoRef.current.playbackRate = sp;
                        setActiveMenu('none');
                      }}
                      className={`w-full px-3 py-1.5 text-start text-xs font-mono tabular-nums hover:bg-[#123D2A] dark:hover:bg-[#202020] ${
                        playbackRate === sp ? 'text-[#FF7A00] font-semibold' : 'text-white'
                      }`}
                    >
                      {sp === 1 ? '1x (Normal)' : `${sp}x`}
                    </button>
                  ))}
                </div>
              )}

              {activeMenu === 'subtitles' && (
                <div className="absolute bottom-11 end-8 w-44 rounded-lg bg-[#081F16]/95 dark:bg-[#181818]/95 border border-[#1B5138] dark:border-[#2A2A2A] py-1 shadow-xl z-30">
                  <p className="px-3 py-1.5 text-[11px] font-semibold text-[#83A392] dark:text-[#B3B3B3]">{t('player.subtitles')}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSubIndex(-1);
                      setActiveMenu('none');
                    }}
                    className={`w-full px-3 py-1.5 text-start text-xs hover:bg-[#123D2A] dark:hover:bg-[#202020] ${
                      activeSubIndex === -1 ? 'text-[#FF7A00] font-semibold' : 'text-white'
                    }`}
                  >
                    {t('player.subtitlesOff')}
                  </button>
                  {tracks.length === 0 ? (
                    <p className="px-3 py-1.5 text-[11px] text-[#83A392] dark:text-[#B3B3B3]">No WebVTT tracks linked</p>
                  ) : (
                    tracks.map((tr, i) => (
                      <button
                        key={`${tr.lang}-${i}`}
                        type="button"
                        onClick={() => {
                          setActiveSubIndex(i);
                          setActiveMenu('none');
                        }}
                        className={`w-full px-3 py-1.5 text-start text-xs hover:bg-[#123D2A] dark:hover:bg-[#202020] ${
                          activeSubIndex === i ? 'text-[#FF7A00] font-semibold' : 'text-white'
                        }`}
                      >
                        {tr.label}
                      </button>
                    ))
                  )}
                </div>
              )}

              {activeMenu === 'audio' && (
                <div className="absolute bottom-11 end-14 w-44 rounded-lg bg-[#081F16]/95 dark:bg-[#181818]/95 border border-[#1B5138] dark:border-[#2A2A2A] py-1 shadow-xl z-30">
                  <p className="px-3 py-1.5 text-[11px] font-semibold text-[#83A392] dark:text-[#B3B3B3]">{t('player.audio')}</p>
                  {audioTracks.map((at) => (
                    <button
                      key={at.id}
                      type="button"
                      onClick={() => {
                        setActiveAudioId(at.id);
                        if (hlsRef.current) hlsRef.current.audioTrack = at.id;
                        setActiveMenu('none');
                      }}
                      className={`w-full px-3 py-1.5 text-start text-xs hover:bg-[#123D2A] dark:hover:bg-[#202020] ${
                        activeAudioId === at.id ? 'text-[#FF7A00] font-semibold' : 'text-white'
                      }`}
                    >
                      {at.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
