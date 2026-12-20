export type Music = {
  play(): Promise<void>;
  pause(): void;
  setVolume(volume: number): void;
  /** Use an audio file, or null for the built-in melody. Stops playback. */
  setSong(file: File | null): void;
  destroy(): void;
};

// C, G, Am, F as rising notes (MIDI numbers)
const CHORDS = [
  [48, 55, 60, 64, 67, 72, 67, 64],
  [43, 50, 59, 62, 67, 71, 67, 62],
  [45, 52, 60, 64, 69, 72, 69, 64],
  [41, 48, 57, 60, 65, 69, 65, 60],
];
const STEP = 0.36; // seconds between notes
const LOOKAHEAD = 2; // background tabs only run timers about once a second

/** The melody is generated in the browser, so there is no file or licence. */
export function createMusic(): Music {
  const audio = new Audio();
  audio.loop = true;
  let songUrl = '';
  let volume = 0.5;
  let ctx: AudioContext | null = null;
  let output: GainNode | null = null;
  let timer = 0;
  let step = 0;
  let nextTime = 0;

  function start() {
    ctx = new AudioContext();
    output = ctx.createGain();
    output.gain.value = volume;
    output.connect(ctx.destination);
    nextTime = ctx.currentTime + 0.1;
  }

  function note(midi: number, time: number, level: number, length: number) {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    osc.connect(gain).connect(output!);
    osc.start(time);
    osc.stop(time + length);
  }

  function schedule() {
    while (nextTime < ctx!.currentTime + LOOKAHEAD) {
      const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];
      const beat = step % 8;
      note(chord[beat], nextTime, beat === 0 ? 0.3 : 0.18, beat === 0 ? 3 : 1.8);
      step++;
      nextTime += STEP;
    }
  }

  function pause() {
    audio.pause();
    window.clearInterval(timer);
    void ctx?.suspend();
  }

  return {
    async play() {
      pause();
      if (songUrl) {
        await audio.play();
        return;
      }
      if (!ctx) start();
      await ctx!.resume();
      schedule();
      timer = window.setInterval(schedule, 250);
    },
    pause,
    setVolume(value) {
      volume = value;
      audio.volume = value;
      if (ctx && output) output.gain.setTargetAtTime(value, ctx.currentTime, 0.03);
    },
    setSong(file) {
      pause();
      if (songUrl) URL.revokeObjectURL(songUrl);
      songUrl = file ? URL.createObjectURL(file) : '';
      if (songUrl) audio.src = songUrl;
      else audio.removeAttribute('src');
      audio.volume = volume;
    },
    destroy() {
      pause();
      if (songUrl) URL.revokeObjectURL(songUrl);
      void ctx?.close();
    },
  };
}
