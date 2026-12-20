'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createMusic, type Music } from '@/lib/music';
import styles from './TypographyPortrait.module.css';

type Props = { open: boolean; onToggle: () => void };

export default function MusicPanel({ open, onToggle }: Props) {
  const musicRef = useRef<Music | null>(null);
  const [playing, setPlaying] = useState(false);
  const [song, setSong] = useState('');
  const [volume, setVolume] = useState(0.5);
  const [error, setError] = useState('');

  useEffect(() => {
    const music = createMusic();
    musicRef.current = music;
    return () => music.destroy();
  }, []);

  async function play() {
    try {
      await musicRef.current!.play();
      setPlaying(true);
      setError('');
    } catch {
      musicRef.current!.setSong(null);
      setSong('');
      setPlaying(false);
      setError('That song could not be played. Try an MP3.');
    }
  }

  function pause() {
    musicRef.current!.pause();
    setPlaying(false);
  }

  function handleSong(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    musicRef.current!.setSong(file);
    setSong(file.name);
    void play();
  }

  function playMelody() {
    musicRef.current!.setSong(null);
    setSong('');
    void play();
  }

  return (
    <>
      <button type="button" className={styles.btn} aria-expanded={open} onClick={onToggle}>
        {playing ? '♫ Music on' : '♪ Music'}
      </button>
      {open && (
        <section className={styles.panel} aria-label="Music">
          <p className={styles.songName}>{song || 'Built-in melody'}</p>
          <div className={styles.row}>
            <button type="button" className={styles.primary} onClick={playing ? pause : play}>
              {playing ? 'Pause' : 'Play'}
            </button>
            <label className={styles.btn}>
              Choose a song
              <input
                className={styles.fileInput}
                type="file"
                accept="audio/*"
                onChange={handleSong}
              />
            </label>
            {song && (
              <button type="button" className={styles.btn} onClick={playMelody}>
                Use melody
              </button>
            )}
          </div>
          <label className={styles.row}>
            Volume
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => {
                const value = Number(e.target.value);
                setVolume(value);
                musicRef.current!.setVolume(value);
              }}
            />
          </label>
          {error && <p role="alert">{error}</p>}
        </section>
      )}
    </>
  );
}
