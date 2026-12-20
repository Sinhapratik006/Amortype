'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createPortrait, type Portrait } from '@/lib/portrait';
import styles from './TypographyPortrait.module.css';

export default function TypographyPortrait() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const portraitRef = useRef<Portrait | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const portrait = createPortrait(canvasRef.current!, tooltipRef.current!);
    portraitRef.current = portrait;
    return () => {
      portrait.destroy();
      portraitRef.current = null;
    };
  }, []);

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
      <div className={styles.ui}>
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
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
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
