import { COFFEE_URL } from '@/lib/config';
import styles from './TypographyPortrait.module.css';

export default function CoffeeCard() {
  if (!COFFEE_URL) {
    if (process.env.NODE_ENV === 'production') return null;
    return (
      <aside className={styles.coffee}>
        <p>Set COFFEE_URL in lib/config.ts to show your coffee link.</p>
      </aside>
    );
  }
  // Without https:// the browser would look for the page on this site
  const href = /^https?:\/\//i.test(COFFEE_URL) ? COFFEE_URL : `https://${COFFEE_URL}`;
  return (
    <aside className={styles.coffee} aria-label="Support this project">
      <p>Made someone smile?</p>
      <a href={href} target="_blank" rel="noopener noreferrer">
        ☕ Buy me a coffee
      </a>
    </aside>
  );
}
