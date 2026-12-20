'use client';

import { useState, type FormEvent } from 'react';
import styles from './TypographyPortrait.module.css';

type Props = {
  open: boolean;
  onToggle: () => void;
  /** Custom lines, or an empty list for the 50 languages. */
  lines: string[];
  onApply: (lines: string[]) => void;
};

export default function TextPanel({ open, onToggle, lines, onApply }: Props) {
  return (
    <>
      <button type="button" className={styles.btn} aria-expanded={open} onClick={onToggle}>
        Edit Text
      </button>
      {open && <TextForm lines={lines} onApply={onApply} />}
    </>
  );
}

function TextForm({ lines, onApply }: Pick<Props, 'lines' | 'onApply'>) {
  const [draft, setDraft] = useState(lines.join('\n'));
  const parsed = draft.split('\n').map((line) => line.trim()).filter(Boolean);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (parsed.length) onApply(parsed);
  }

  return (
    <form className={styles.panel} aria-label="Edit text" onSubmit={submit}>
      <label htmlFor="portrait-text">
        Your words, one phrase per line. The zoom starts on the first one.
      </label>
      <textarea
        id="portrait-text"
        className={styles.textarea}
        rows={5}
        maxLength={2000}
        autoFocus
        placeholder={'A name\nA date\nAn inside joke'}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className={styles.row}>
        <button type="submit" className={styles.primary} disabled={!parsed.length}>
          Apply
        </button>
        <button type="button" className={styles.btn} onClick={() => onApply([])}>
          Use 50 languages
        </button>
      </div>
    </form>
  );
}
