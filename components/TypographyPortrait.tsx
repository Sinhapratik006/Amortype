'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createPortrait, type Portrait } from '@/lib/portrait';
import CoffeeCard from './CoffeeCard';
import MusicPanel from './MusicPanel';
import TextPanel from './TextPanel';
import styles from './TypographyPortrait.module.css';

const TEXT_KEY = 'amortype-text';

/** Storage can be blocked or hold old data, so failures mean "no saved text". */
function loadLines(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(TEXT_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((l) => typeof l === 'string' && l.trim()) : [];
  } catch {
    return [];
  }
}

export default function TypographyPortrait() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const portraitRef = useRef<Portrait | null>(null);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<'text' | 'music' | null>(null);
  const [lines, setLines] = useState<string[]>([]);

  useEffect(() => {
    const portrait = createPortrait(canvasRef.current!, tooltipRef.current!);
    portraitRef.current = portrait;
    const saved = loadLines();
    if (saved.length) {
      portrait.setText(saved);
      setLines(saved);
    }
    return () => {
      portrait.destroy();
      portraitRef.current = null;
    };
  }, []);

  function toggle(name: 'text' | 'music') {
    setPanel((current) => (current === name ? null : name));
  }

  function applyText(next: string[]) {
    setLines(next);
    setPanel(null);
    portraitRef.current?.setText(next);
    try {
      localStorage.setItem(TEXT_KEY, JSON.stringify(next));
    } catch {
      // The text still works, it just won't be remembered
    }
  }

  async function handleUpload(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = ''; // lets the same file be chosen again
    if (!file) return;

    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      portraitRef.current?.setImage(img);
      setError('');
    } catch {
      setError('That file could not be opened. Try a JPG or PNG.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return (
    <main>
      <div
        className={styles.ui}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setPanel(null);
        }}
      >
        <label className={styles.btn}>
          Upload Photo
          <input
            className={styles.fileInput}
            type="file"
            accept="image/*"
            onChange={handleUpload}
          />
        </label>
        <button
          type="button"
          className={styles.btn}
          onClick={() => portraitRef.current?.replay()}
        >
          Replay Zoom
        </button>
        <TextPanel
          open={panel === 'text'}
          onToggle={() => toggle('text')}
          lines={lines}
          onApply={applyText}
        />
        <MusicPanel open={panel === 'music'} onToggle={() => toggle('music')} />
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <CoffeeCard />
      <div ref={tooltipRef} className={styles.tooltip} />
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label="Portrait made of the words I love you in many languages"
      />
    </main>
  );
}
