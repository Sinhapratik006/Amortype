import { PHRASES, type Phrase } from './phrases';

const BACKGROUND = '#050505';
const FONT_SIZE = 9;
const LINE_HEIGHT = 10;
const FONT = `600 ${FONT_SIZE}px system-ui, sans-serif`;
const SPOT_RADIUS = 130;
const START_ZOOM = 10;
const ZOOM_MS = 3200;
/** 0 = letters only. Higher makes the photo easier to recognise. */
const PHOTO_UNDERLAY = 0.35;

type Word = Phrase & { x: number; y: number; w: number; phase: number };

export type Portrait = {
  setImage(img: HTMLImageElement): void;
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
  const spot = makeCanvas(SPOT_RADIUS * 2, SPOT_RADIUS * 2);

  let width = 0;
  let height = 0;
  let dpr = 1;
  let image: HTMLImageElement | null = null;
  let colorPhoto = makeCanvas(1, 1).canvas;
  let grayPhoto = makeCanvas(1, 1).canvas;
  let words: Word[] = [];
  let zoomStart: number | null = null; // null: starts on the next frame
  let frame = 0;
  const pointer = { x: 0, y: 0, active: false };

  function buildPhoto() {
    const color = makeCanvas(width, height);
    color.ctx.fillStyle = '#000';
    color.ctx.fillRect(0, 0, width, height);
    if (image) {
      const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
      const w = image.naturalWidth * scale;
      const h = image.naturalHeight * scale;
      color.ctx.imageSmoothingQuality = 'high';
      color.ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    } else {
      drawHeart(color.ctx, width, height);
    }

    const gray = makeCanvas(width, height);
    const data = color.ctx.getImageData(0, 0, color.canvas.width, color.canvas.height);
    const px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      const lum = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
      // Brightened, because the gaps between letters darken the picture
      px[i] = px[i + 1] = px[i + 2] = 255 * Math.min(1, 1.2 * Math.pow(lum, 0.8));
    }
    gray.ctx.putImageData(data, 0, 0);

    colorPhoto = color.canvas;
    grayPhoto = gray.canvas;
  }

  function buildWords() {
    ctx.font = FONT;
    const widths = PHRASES.map((p) => ctx.measureText(p.text + ' ').width);
    const add = (index: number, x: number, y: number) =>
      words.push({ ...PHRASES[index], x, y, w: widths[index], phase: Math.random() * Math.PI * 2 });

    words = [];
    let next = 1;
    const take = () => next++ % PHRASES.length;
    const rows = Math.ceil(height / 2 / LINE_HEIGHT);

    for (let row = -rows; row <= rows; row++) {
      const y = height / 2 + row * LINE_HEIGHT;
      // Varying the row start stops phrases lining up in columns
      let x = -Math.random() * 60;
      if (row === 0) {
        // The intro zooms out from this exact spot
        const start = width / 2 - ctx.measureText(PHRASES[0].text).width / 2;
        add(0, start, y);
        for (let left = start; left > 0; ) {
          const index = take();
          left -= widths[index];
          add(index, left, y);
        }
        x = start + widths[0];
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
      s.globalCompositeOperation = 'source-over';
      s.clearRect(0, 0, r * 2, r * 2);
      s.drawImage(colorPhoto, r - pointer.x, r - pointer.y);
      // Adding the photo to itself brightens it without shifting the hue much
      s.globalCompositeOperation = 'lighter';
      s.globalAlpha = 0.5;
      s.drawImage(colorPhoto, r - pointer.x, r - pointer.y);
      s.globalAlpha = 1;
      s.globalCompositeOperation = 'destination-in';
      const mask = s.createRadialGradient(r, r, r * 0.5, r, r, r);
      mask.addColorStop(0, '#000');
      mask.addColorStop(1, 'transparent');
      s.fillStyle = mask;
      s.fillRect(0, 0, r * 2, r * 2);
      ctx.drawImage(spot.canvas, pointer.x - r, pointer.y - r);
    }

    // 4. A faint photo and the background behind the letters, then a soft glow
    ctx.globalCompositeOperation = 'destination-over';
    ctx.globalAlpha = PHOTO_UNDERLAY * eased;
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
    tooltip.textContent = `${word.lang} · ${word.text}`;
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
    replay,
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controller.abort();
    },
  };
}
