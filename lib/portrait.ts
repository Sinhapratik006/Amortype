import { PHRASES, type Phrase } from './phrases';

const BACKGROUND = '#050505';
const FONT_SIZE = 7.5;
const LINE_HEIGHT = 8;
const FONT = `600 ${FONT_SIZE}px system-ui, sans-serif`;
const SPOT_RADIUS = 130;
const START_ZOOM = 10;
const ZOOM_MS = 3200;
/** 0 = letters only. Higher makes the photo easier to recognise. */
const PHOTO_UNDERLAY = 0.6;
/** Boosts local detail such as eyes, lips and hair. 0 = off. */
const DETAIL = 0.7;

type Word = {
  phrase: Phrase;
  text: string;
  x: number;
  y: number;
  w: number;
  phase: number;
};

export type Portrait = {
  setImage(img: HTMLImageElement): void;
  /** An empty list restores the 50 languages. */
  setText(lines: string[]): void;
  replay(): void;
  destroy(): void;
};

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return { canvas, ctx };
}

function luminance(px: Uint8ClampedArray, i: number) {
  return 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
}

/** Black and white copy of part of a canvas, with contrast and detail boosted. */
function enhance(source: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  const sharp = makeCanvas(w, h);
  sharp.ctx.drawImage(source, x, y, w, h, 0, 0, w, h);
  const data = sharp.ctx.getImageData(0, 0, w, h);
  const px = data.data;

  // Shrinking and enlarging is a cheap blur that works in every browser
  const k = Math.max(1, Math.min(w, h) / 60);
  const small = makeCanvas(w / k, h / k);
  small.ctx.imageSmoothingQuality = 'high';
  small.ctx.drawImage(sharp.canvas, 0, 0, small.canvas.width, small.canvas.height);
  const blurred = makeCanvas(w, h);
  blurred.ctx.imageSmoothingQuality = 'high';
  blurred.ctx.drawImage(small.canvas, 0, 0, w, h);
  const soft = blurred.ctx.getImageData(0, 0, w, h).data;

  // Darkest and brightest 1% become black and white
  const histogram = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) histogram[Math.round(luminance(px, i))]++;
  const cut = (px.length / 4) * 0.01;
  let low = 0;
  let high = 255;
  for (let n = histogram[0]; n < cut && low < 255; ) n += histogram[++low];
  for (let n = histogram[255]; n < cut && high > 0; ) n += histogram[--high];
  // The minimum range avoids amplifying noise in flat photos
  const range = Math.max(80, high - low);

  for (let i = 0; i < px.length; i += 4) {
    const lum = luminance(px, i);
    const level = (lum + DETAIL * (lum - luminance(soft, i)) - low) / range;
    px[i] = px[i + 1] = px[i + 2] = 255 * Math.pow(Math.min(1, Math.max(0, level)), 0.85);
  }
  return data;
}

/** Shown until a photo is uploaded. */
function drawHeart(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const s = Math.min(width, height) * 0.4;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  const grad = ctx.createRadialGradient(-s * 0.3, -s * 0.35, s * 0.05, 0, 0, s * 1.15);
  grad.addColorStop(0, '#ffe3e6');
  grad.addColorStop(0.5, '#ff6f91');
  grad.addColorStop(1, '#8e1b3f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.95);
  ctx.bezierCurveTo(-s * 1.7, -s * 0.15, -s * 0.85, -s * 1.35, 0, -s * 0.5);
  ctx.bezierCurveTo(s * 0.85, -s * 1.35, s * 1.7, -s * 0.15, 0, s * 0.95);
  ctx.fill();
  ctx.restore();
}

/**
 * The text is drawn in white and used as a stencil for the photo, so every
 * pixel of every letter takes its own shade. Phrases are still drawn whole,
 * which keeps joined scripts such as Arabic and Hindi intact.
 */
export function createPortrait(canvas: HTMLCanvasElement, tooltip: HTMLElement): Portrait {
  const ctx = canvas.getContext('2d')!;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let width = 0;
  let height = 0;
  let dpr = 1;
  let spot = makeCanvas(1, 1);
  let image: HTMLImageElement | null = null;
  let colorPhoto = makeCanvas(1, 1).canvas;
  let grayPhoto = makeCanvas(1, 1).canvas;
  let words: Word[] = [];
  let phrases = PHRASES;
  let zoomStart: number | null = null; // null: starts on the next frame
  let frame = 0;
  const pointer = { x: 0, y: 0, active: false };

  function buildPhoto() {
    // Built at the screen's real resolution so it stays sharp on phones
    const color = makeCanvas(width * dpr, height * dpr);
    const W = color.canvas.width;
    const H = color.canvas.height;
    color.ctx.fillStyle = '#000';
    color.ctx.fillRect(0, 0, W, H);
    const gray = makeCanvas(W, H);

    if (image) {
      const scale = Math.min(W / image.naturalWidth, H / image.naturalHeight);
      const w = Math.max(1, Math.round(image.naturalWidth * scale));
      const h = Math.max(1, Math.round(image.naturalHeight * scale));
      const x = Math.round((W - w) / 2);
      const y = Math.round((H - h) / 2);
      color.ctx.imageSmoothingQuality = 'high';
      color.ctx.drawImage(image, x, y, w, h);
      gray.ctx.fillRect(0, 0, W, H);
      gray.ctx.putImageData(enhance(color.canvas, x, y, w, h), x, y);
    } else {
      drawHeart(color.ctx, W, H);
      const data = color.ctx.getImageData(0, 0, W, H);
      const px = data.data;
      for (let i = 0; i < px.length; i += 4) {
        px[i] = px[i + 1] = px[i + 2] = Math.min(255, 1.2 * luminance(px, i));
      }
      gray.ctx.putImageData(data, 0, 0);
    }

    colorPhoto = color.canvas;
    grayPhoto = gray.canvas;
  }

  function buildWords() {
    ctx.font = FONT;
    // Very short phrases are repeated within one word to keep drawing fast
    const texts = phrases.map(({ text }) => {
      const single = ctx.measureText(text + ' ').width;
      return (text + ' ').repeat(Math.max(1, Math.ceil(24 / single)));
    });
    const widths = texts.map((text) => ctx.measureText(text).width);
    const add = (index: number, x: number, y: number, text = texts[index], w = widths[index]) =>
      words.push({ phrase: phrases[index], text, x, y, w, phase: Math.random() * Math.PI * 2 });

    words = [];
    let next = 1;
    const take = () => next++ % phrases.length;
    const rows = Math.ceil(height / 2 / LINE_HEIGHT);

    for (let row = -rows; row <= rows; row++) {
      const y = height / 2 + row * LINE_HEIGHT;
      // Varying the row start stops phrases lining up in columns
      let x = -Math.random() * 60;
      if (row === 0) {
        // The intro zooms out from this exact spot
        const first = phrases[0].text;
        const start = width / 2 - ctx.measureText(first).width / 2;
        const firstWidth = ctx.measureText(first + ' ').width;
        add(0, start, y, first, firstWidth);
        for (let left = start; left > 0; ) {
          const index = take();
          left -= widths[index];
          add(index, left, y);
        }
        x = start + firstWidth;
      }
      while (x < width) {
        const index = take();
        add(index, x, y);
        x += widths[index];
      }
    }
  }

  function draw(time: number) {
    frame = 0;
    zoomStart ??= time;
    const t = reducedMotion.matches ? 1 : Math.min(1, (time - zoomStart) / ZOOM_MS);
    const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    const zoom = START_ZOOM ** (1 - eased);
    const spotlight = pointer.active && t === 1;
    let hovered: Word | null = null;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(
      dpr * zoom, 0, 0, dpr * zoom,
      (dpr * width * (1 - zoom)) / 2,
      (dpr * height * (1 - zoom)) / 2,
    );

    // 1. Text stencil, only for what is on screen
    const left = (width / 2) * (1 - 1 / zoom);
    const right = width - left;
    const top = (height / 2) * (1 - 1 / zoom) - LINE_HEIGHT;
    const bottom = height - top;
    ctx.font = FONT;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    for (const word of words) {
      if (word.y < top || word.y > bottom || word.x > right || word.x + word.w < left) continue;
      let y = word.y;
      if (spotlight) {
        const dist = Math.hypot(word.x + word.w / 2 - pointer.x, word.y - pointer.y);
        if (dist < SPOT_RADIUS && !reducedMotion.matches) {
          y += Math.sin(time * 0.005 + word.phase) * 3 * (1 - dist / SPOT_RADIUS);
        }
        if (
          pointer.x >= word.x && pointer.x < word.x + word.w &&
          Math.abs(pointer.y - word.y) <= LINE_HEIGHT / 2
        ) hovered = word;
      }
      ctx.fillText(word.text, word.x, y);
    }

    // 2. Photo in black and white, through the stencil
    ctx.globalCompositeOperation = 'source-in';
    ctx.drawImage(grayPhoto, 0, 0, width, height);
    ctx.globalCompositeOperation = 'source-atop';
    if (zoom > 1) {
      // Keeps the opening words readable even where the photo is dark
      ctx.fillStyle = `rgba(255, 255, 255, ${0.6 * (1 - eased)})`;
      ctx.fillRect(0, 0, width, height);
    }

    // 3. Original colours around the pointer
    if (spotlight) {
      const r = SPOT_RADIUS;
      const s = spot.ctx;
      s.setTransform(dpr, 0, 0, dpr, 0, 0);
      s.globalCompositeOperation = 'source-over';
      s.clearRect(0, 0, r * 2, r * 2);
      s.drawImage(colorPhoto, r - pointer.x, r - pointer.y, width, height);
      // Adding the photo to itself brightens it without shifting the hue much
      s.globalCompositeOperation = 'lighter';
      s.globalAlpha = 0.5;
      s.drawImage(colorPhoto, r - pointer.x, r - pointer.y, width, height);
      s.globalAlpha = 1;
      s.globalCompositeOperation = 'destination-in';
      const mask = s.createRadialGradient(r, r, r * 0.5, r, r, r);
      mask.addColorStop(0, '#000');
      mask.addColorStop(1, 'transparent');
      s.fillStyle = mask;
      s.fillRect(0, 0, r * 2, r * 2);
      ctx.drawImage(spot.canvas, pointer.x - r, pointer.y - r, r * 2, r * 2);
    }

    // 4. A faint photo and the background behind the letters, then a soft glow
    ctx.globalCompositeOperation = 'destination-over';
    ctx.globalAlpha = PHOTO_UNDERLAY * eased;
    if (spotlight) {
      ctx.drawImage(
        spot.canvas,
        pointer.x - SPOT_RADIUS, pointer.y - SPOT_RADIUS, SPOT_RADIUS * 2, SPOT_RADIUS * 2,
      );
    }
    ctx.drawImage(grayPhoto, 0, 0, width, height);
    ctx.globalAlpha = 1;
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    if (spotlight) {
      const glow = ctx.createRadialGradient(
        pointer.x, pointer.y, 0, pointer.x, pointer.y, SPOT_RADIUS,
      );
      glow.addColorStop(0, 'rgba(255, 220, 200, 0.14)');
      glow.addColorStop(1, 'rgba(255, 220, 200, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(
        pointer.x - SPOT_RADIUS, pointer.y - SPOT_RADIUS, SPOT_RADIUS * 2, SPOT_RADIUS * 2,
      );
    }

    updateTooltip(hovered);
    // Nothing moves once the zoom is over and the pointer has left
    if (t < 1 || pointer.active) requestDraw();
  }

  function updateTooltip(word: Word | null) {
    if (!word) {
      tooltip.style.opacity = '0';
      return;
    }
    const { lang, text } = word.phrase;
    tooltip.textContent = lang ? `${lang} · ${text}` : text;
    const x = Math.max(8, Math.min(pointer.x + 16, width - tooltip.offsetWidth - 8));
    const y = Math.max(8, pointer.y - 44);
    tooltip.style.transform = `translate(${x}px, ${y}px)`;
    tooltip.style.opacity = '1';
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    spot = makeCanvas(SPOT_RADIUS * 2 * dpr, SPOT_RADIUS * 2 * dpr);
    buildPhoto();
    buildWords();
    requestDraw();
  }

  function replay() {
    zoomStart = null;
    requestDraw();
  }

  function onPointer(e: PointerEvent) {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
    requestDraw();
  }

  function onPointerEnd(e: PointerEvent) {
    if (e.type === 'pointerup' && e.pointerType === 'mouse') return;
    pointer.active = false;
    requestDraw();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const controller = new AbortController();
  const { signal } = controller;
  canvas.addEventListener('pointerdown', onPointer, { signal });
  canvas.addEventListener('pointermove', onPointer, { signal });
  canvas.addEventListener('pointerup', onPointerEnd, { signal });
  canvas.addEventListener('pointerleave', onPointerEnd, { signal });
  canvas.addEventListener('pointercancel', onPointerEnd, { signal });

  return {
    setImage(img) {
      image = img;
      if (width && height) buildPhoto();
      replay();
    },
    setText(lines) {
      phrases = lines.length ? lines.map((text) => ({ lang: '', text })) : PHRASES;
      if (width && height) buildWords();
      replay();
    },
    replay,
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controller.abort();
    },
  };
}
