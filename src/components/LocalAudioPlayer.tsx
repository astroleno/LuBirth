import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export type LocalAudioTrack = {
  title: string;
  file: string;
  artist?: string;
  cover?: string;
};

type LocalAudioPlayerProps = {
  basePath?: string;
  tracks: LocalAudioTrack[];
  autoPlay?: boolean;
  playOnFirstInteraction?: boolean | 'entry';
  portal?: HTMLElement | null;
  compact?: boolean;
  brightness?: number;
};

// The release check verifies anonymous CORS for the primary site. Leave
// unverified remote tracks on the native playback path.
function canFilter(src: string) {
  const origin = new URL(src, document.baseURI).origin;
  return origin === location.origin || (origin === 'https://media.aitoshuu.me' && ['https://aitoshuu.me', 'https://aitoshuu.art'].includes(location.origin));
}

function setTone(filter: BiquadFilterNode, brightness: number) {
  const now = filter.context.currentTime;
  filter.gain.setTargetAtTime(-4 * (1 - brightness), now, .55);
}

const LocalAudioPlayer: React.FC<LocalAudioPlayerProps> = ({
  basePath = '',
  portal,
  tracks,
  autoPlay = false,
  playOnFirstInteraction = true,
  compact = false,
  brightness,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState<number>(0);
  const [progress, setProgress] = useState<number>(0);

  const current = tracks[index];
  const src = useMemo(() => {
    const u = (current?.file || '').replace(/^\/+/, '');
    return basePath ? `${basePath.replace(/\/+$/, '')}/${u}` : u;
  }, [current?.file, basePath]);

  const graph = useRef<{ context: AudioContext; shelf: BiquadFilterNode } | null>(null);
  const tone = useRef(brightness);
  const filtered = brightness !== undefined && typeof AudioContext !== 'undefined' && canFilter(src);
  useEffect(() => {
    tone.current = brightness;
    if (graph.current) setTone(graph.current.shelf, brightness ?? 1);
  }, [brightness]);
  useEffect(() => () => {
    void graph.current?.context.close();
    graph.current = null;
  }, []);

  const play = React.useCallback((el: HTMLAudioElement) => {
    if (filtered && !graph.current) {
      let context: AudioContext | undefined;
      try {
        context = new AudioContext();
        const shelf = context.createBiquadFilter();
        shelf.type = 'highshelf';
        shelf.frequency.value = 2600;
        setTone(shelf, tone.current ?? 1);
        shelf.connect(context.destination);
        context.createMediaElementSource(el).connect(shelf);
        graph.current = { context, shelf };
      } catch {
        void context?.close();
      }
    }
    const context = graph.current?.context;
    if (context) void context.resume().catch(() => {});
    void el.play().catch(() => {});
  }, [filtered]);

  const started = useRef(false);
  useEffect(() => {
    if (!playOnFirstInteraction || started.current) return;
    const events = new AbortController();
    const handler = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element) || rootRef.current?.contains(target) || portal?.contains(target)) return;
      if (playOnFirstInteraction === 'entry' && !(event.type === 'submit'
        ? target.matches('.birth-form') : target.closest('[data-sound-entry]'))) return;
      events.abort();
      const el = audioRef.current;
      if (!started.current && el?.paused) play(el);
    };
    const options = { capture: true, signal: events.signal };
    window.addEventListener('click', handler, options);
    if (playOnFirstInteraction === 'entry') window.addEventListener('submit', handler, options);
    else window.addEventListener('keydown', handler, options);
    return () => events.abort();
  }, [playOnFirstInteraction, play, portal]);

  const onPlay = () => { started.current = true; setIsPlaying(true); };
  const onPause = () => {
    setIsPlaying(false);
    const context = graph.current?.context;
    if (context?.state === 'running') void context.suspend().catch(() => {});
  };
  const onEnd = () => {
    setIsPlaying(false);
    if (index < tracks.length - 1) setIndex((i) => i + 1); else setIndex(0);
  };
  const onLoadedMetadata = () => {
    const el = audioRef.current; if (!el) return; setDuration(Number.isFinite(el.duration) ? el.duration : 0);
  };
  const onTimeUpdate = () => {
    const el = audioRef.current; if (!el) return; setProgress(el.currentTime || 0);
  };

  useEffect(() => {
    const el = audioRef.current; if (!el) return;
    try { el.currentTime = 0; } catch {}
    if (autoPlay || isPlaying) { play(el); } else { el.pause(); }
  }, [src]);

  const togglePlay = (ev?: React.MouseEvent | React.KeyboardEvent) => {
    if (ev) {
      // @ts-ignore
      ev.stopPropagation?.();
      // @ts-ignore
      ev.nativeEvent?.stopImmediatePropagation?.();
    }
    const el = audioRef.current; if (!el) return;
    started.current = true;
    if (el.paused) { play(el); } else { el.pause(); }
  };

  const handleSeek = (value: number) => {
    const el = audioRef.current; if (!el) return;
    try { el.currentTime = value; } catch {}
  };

  return (
    <div ref={rootRef} style={{ width: compact ? 44 : '100%', height: 52, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {portal && createPortal(
        <button type="button" aria-label={isPlaying ? '暂停音乐' : '播放音乐'}
          title={isPlaying ? '暂停音乐' : '播放音乐'} onClick={togglePlay}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {isPlaying ? <path d="M3 10v4m4.5-8v12M12 3v18m4.5-13v8M21 10v4" />
              : <path d="M3 10v4m4.5-4v8M12 3v5m0 6v7m4.5-13v5M21 10v4M3 3l18 18" />}
          </svg>
        </button>, portal)}
      <audio
        ref={audioRef}
        crossOrigin={filtered ? 'anonymous' : undefined}
        src={src}
        loop={compact && tracks.length === 1}
        onPlay={onPlay}
        onPause={onPause}
        onEnded={onEnd}
        onLoadedMetadata={compact ? undefined : onLoadedMetadata}
        onTimeUpdate={compact ? undefined : onTimeUpdate}
        preload="none"
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: compact ? 44 : '100%', maxWidth: 400, justifyContent: 'center', height: 52 }}>
        <button
          aria-label={isPlaying ? '暂停' : '播放'}
          onClick={(e)=>togglePlay(e)}
          style={{
            background: 'transparent',
            color: '#fff',
            border: 'none',
            width: 44,
            height: 44,
            flexShrink: 0,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          {isPlaying ? (
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
              <g fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </g>
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
              <g>
                <path d="M8 5v14l11-7z" fill="currentColor"/>
                <path d="M8 5v14l11-7z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" opacity="0.7"/>
              </g>
            </svg>
          )}
        </button>

        {!compact && <input
          type="range"
          aria-label="音乐播放进度"
          min={0}
          max={Math.floor(duration || 0)}
          step={1}
          value={Math.min(Math.floor(progress), Math.floor(duration || 0))}
          onChange={(e) => handleSeek(Number(e.target.value))}
          style={{ flex: '0 1 340px', maxWidth: '100%', margin: 0, alignSelf: 'center' }}
        />}
      </div>
    </div>
  );
};

export default LocalAudioPlayer;
