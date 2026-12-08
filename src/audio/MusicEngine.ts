import { DrumKitStyle, JudgeKind, MinigameTheme, SongSectionName, SongSpec, TargetVariant } from '../types/game';

const NOTE_FREQ: Record<string, number> = {
  C2: 65.41, Cs2: 69.30, Db2: 69.30, D2: 73.42, Ds2: 77.78, Eb2: 77.78, E2: 82.41, F2: 87.31, Fs2: 92.50, Gb2: 92.50, G2: 98.00, Gs2: 103.83, Ab2: 103.83, A2: 110.00, As2: 116.54, Bb2: 116.54, B2: 123.47,
  C3: 130.81, Cs3: 138.59, Db3: 138.59, D3: 146.83, Ds3: 155.56, Eb3: 155.56, E3: 164.81, F3: 174.61, Fs3: 185.00, Gb3: 185.00, G3: 196.00, Gs3: 207.65, Ab3: 207.65, A3: 220.00, As3: 233.08, Bb3: 233.08, B3: 246.94,
  C4: 261.63, Cs4: 277.18, Db4: 277.18, D4: 293.66, Ds4: 311.13, Eb4: 311.13, E4: 329.63, F4: 349.23, Fs4: 369.99, Gb4: 369.99, G4: 392.00, Gs4: 415.30, Ab4: 415.30, A4: 440.00, As4: 466.16, Bb4: 466.16, B4: 493.88,
  C5: 523.25, Cs5: 554.37, Db5: 554.37, D5: 587.33, Ds5: 622.25, Eb5: 622.25, E5: 659.25, F5: 698.46, Fs5: 739.99, Gb5: 739.99, G5: 783.99, Gs5: 830.61, Ab5: 830.61, A5: 880.00, As5: 932.33, Bb5: 932.33, B5: 987.77,
  C6: 1046.50, Cs6: 1108.73, Db6: 1108.73, D6: 1174.66, Ds6: 1244.51, Eb6: 1244.51, E6: 1318.51, F6: 1396.91, Fs6: 1479.98, G6: 1567.98, A6: 1760.00,
};

export interface StepEventInfo {
  step16: number;
  beat: number;
  isQuarter: boolean;
  isEighth: boolean;
  barIndex: number;
  audioTime: number;
  perfTime: number;
}

class MusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private delayIn: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private isPlaying = false;
  private schedulerId: number | null = null;
  private uiTimeouts: number[] = [];

  private currentSong: SongSpec | null = null;
  private currentBpm = 108;
  private currentStageId = 1;
  private currentSection: SongSectionName = 'intro';
  private nextStepTime = 0;
  private stepCounter = 0;

  private muted = false;
  private onStepCallback: ((info: StepEventInfo) => void) | null = null;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.92, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-16, this.ctx.currentTime);
      comp.knee.setValueAtTime(16, this.ctx.currentTime);
      comp.ratio.setValueAtTime(4, this.ctx.currentTime);
      comp.attack.setValueAtTime(0.004, this.ctx.currentTime);
      comp.release.setValueAtTime(0.18, this.ctx.currentTime);
      comp.connect(this.masterGain);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.setValueAtTime(0.72, this.ctx.currentTime);
      this.musicBus.connect(comp);

      // 合いの手・ミニゲーム効果音はクリアに手前へ！
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.setValueAtTime(1.25, this.ctx.currentTime);
      this.sfxBus.connect(this.masterGain);

      this.delayIn = this.ctx.createGain();
      this.delayIn.gain.setValueAtTime(0.18, this.ctx.currentTime);
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.setValueAtTime(0.21, this.ctx.currentTime);
      const fb = this.ctx.createGain();
      fb.gain.setValueAtTime(0.2, this.ctx.currentTime);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2400, this.ctx.currentTime);

      this.delayIn.connect(delay);
      delay.connect(lp);
      lp.connect(fb);
      fb.connect(delay);
      lp.connect(comp);

      this.buildNoiseBuffer();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private buildNoiseBuffer() {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.5);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.92, this.ctx.currentTime, 0.02);
    }
  }

  public getMuted(): boolean {
    return this.muted;
  }

  public setSection(section: SongSectionName) {
    this.currentSection = section;
  }

  public startSong(
    song: SongSpec,
    bpm: number,
    stageId: number,
    initialSection: SongSectionName,
    onStep: (info: StepEventInfo) => void
  ) {
    this.stop();
    const ctx = this.ensureContext();
    this.currentSong = song;
    this.currentBpm = bpm;
    this.currentStageId = stageId;
    this.currentSection = initialSection;
    this.onStepCallback = onStep;
    this.stepCounter = 0;
    this.isPlaying = true;
    this.nextStepTime = ctx.currentTime + 0.08;

    this.schedulerId = window.setInterval(() => this.schedulerTick(), 20);
  }

  public startPreview(song: SongSpec, stageId = 2) {
    this.startSong(song, song.baseBpm + (stageId - 1) * 4, stageId, 'chorus', () => {});
  }

  public stop() {
    this.isPlaying = false;
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.uiTimeouts.forEach((id) => clearTimeout(id));
    this.uiTimeouts = [];
    this.onStepCallback = null;
  }

  private schedulerTick() {
    if (!this.isPlaying || !this.ctx || !this.currentSong) return;

    const lookaheadSec = 0.13;
    const step16Sec = 60 / this.currentBpm / 4;

    while (this.nextStepTime < this.ctx.currentTime + lookaheadSec) {
      const stepIdx = this.stepCounter;
      const step16 = stepIdx % 16;
      const barIndex = Math.floor(stepIdx / 16);
      const beat = Math.floor(step16 / 4);

      let swingOffset = 0;
      if (this.currentSong.swing > 0 && step16 % 4 === 2) {
        swingOffset = step16Sec * this.currentSong.swing;
      }

      const scheduledAudioTime = this.nextStepTime + swingOffset;
      this.scheduleMusicalStep(
        this.currentSong,
        this.currentStageId,
        this.currentSection,
        stepIdx,
        scheduledAudioTime,
        step16Sec
      );

      const delayMs = Math.max(0, (scheduledAudioTime - this.ctx.currentTime) * 1000);
      const perfAtEvent = performance.now() + delayMs;

      const tId = window.setTimeout(() => {
        if (!this.isPlaying || !this.onStepCallback) return;
        this.onStepCallback({
          step16,
          beat,
          isQuarter: step16 % 4 === 0,
          isEighth: step16 % 2 === 0,
          barIndex,
          audioTime: scheduledAudioTime,
          perfTime: perfAtEvent,
        });
      }, delayMs);
      this.uiTimeouts.push(tId);

      if (this.uiTimeouts.length > 64) {
        this.uiTimeouts.splice(0, 32);
      }

      this.nextStepTime += step16Sec;
      this.stepCounter++;
    }
  }

  private getMusicDest(): AudioNode {
    const ctx = this.ensureContext();
    return this.musicBus ?? ctx.destination;
  }

  private getSfxDest(): AudioNode {
    const ctx = this.ensureContext();
    return this.sfxBus ?? ctx.destination;
  }

  private scheduleMusicalStep(
    song: SongSpec,
    stageId: number,
    section: SongSectionName,
    stepIdx: number,
    time: number,
    step16Sec: number
  ) {
    const pattern = song.sections[section];
    const patIdx = stepIdx % 32;
    const step16 = stepIdx % 16;
    const barInPhrase = Math.floor((stepIdx % 32) / 16);

    const pitchMult = stageId === 4 && section === 'finale' ? 1.122462 : 1.0;

    this.scheduleDrumStep(song.drumKit, stageId, step16, barInPhrase, section, time);

    const bassNote = pattern.bass[patIdx];
    if (bassNote && bassNote !== '-' && NOTE_FREQ[bassNote]) {
      if (stageId > 1 || step16 % 4 === 0) {
        this.playBass(
          NOTE_FREQ[bassNote] * pitchMult,
          step16Sec * (stageId === 1 ? 3.2 : 1.85),
          time,
          song.drumKit === 'funk' || stageId >= 3
        );
      }
    }

    const chord = pattern.harmony[patIdx];
    if (chord && chord !== '-') {
      const chordDur =
        song.drumKit === 'island' || song.drumKit === 'funk'
          ? step16Sec * 1.5
          : step16Sec * 3.1;
      const chordVol =
        stageId === 1 ? 0.032 : section === 'chorus' || section === 'finale' ? 0.068 : 0.05;
      this.playChord(chord, chordDur, time, song.harmonyWave, chordVol, pitchMult);
    }

    if (stageId === 4 && step16 % 2 === 1) {
      const arpChord = this.findNearestChord(pattern.harmony, patIdx);
      if (arpChord) {
        const arpNote = arpChord[stepIdx % arpChord.length];
        if (NOTE_FREQ[arpNote]) {
          this.playArp(NOTE_FREQ[arpNote] * 2 * pitchMult, step16Sec * 0.9, time, 0.035);
        }
      }
    }

    const melNote = pattern.melody[patIdx];
    if (melNote && melNote !== '-' && NOTE_FREQ[melNote]) {
      let holdSteps = 1;
      for (let k = 1; k <= 3; k++) {
        if (pattern.melody[(patIdx + k) % 32] === '-') holdSteps++;
        else break;
      }
      const melDur = step16Sec * holdSteps * 0.88;
      const vol = section === 'chorus' || section === 'finale' ? 0.135 : 0.11;

      const stageWave: OscillatorType =
        stageId === 1
          ? 'triangle'
          : stageId === 2
            ? song.leadWave
            : stageId === 3
              ? 'sawtooth'
              : 'square';

      this.playLead(
        NOTE_FREQ[melNote] * pitchMult,
        melDur,
        time,
        stageWave,
        song.drumKit,
        vol
      );

      if (stageId >= 3 && (section === 'chorus' || section === 'finale')) {
        this.playArp(NOTE_FREQ[melNote] * 2 * pitchMult, melDur * 0.75, time, 0.034);
      }
    }
  }

  private findNearestChord(harmony: (string[] | '-')[], idx: number): string[] | null {
    for (let offset = 0; offset < 8; offset++) {
      const c = harmony[(idx - offset + 32) % 32];
      if (c && c !== '-') return c;
    }
    return null;
  }

  private scheduleDrumStep(
    kit: DrumKitStyle,
    stageId: number,
    step16: number,
    barInPhrase: number,
    section: SongSectionName,
    time: number
  ) {
    const isFill = barInPhrase === 1 && step16 >= 12;
    const energy =
      (section === 'chorus' || section === 'finale' ? 1.15 : section === 'intro' ? 0.85 : 1) *
      (stageId >= 3 ? 1.08 : 0.94);

    if (isFill) {
      if (step16 === 12 || step16 === 14) this.playSnare(time, 0.17 * energy);
      if (step16 === 13 || step16 === 15) this.playTom(time, step16 === 13 ? 195 : 145, 0.17 * energy);
      if (step16 === 15) this.playHat(time, true, 0.08);
      return;
    }

    if (stageId >= 3 && (step16 === 2 || step16 === 10)) {
      this.playWoodblock(time, 1080, 0.065);
    }
    if (stageId >= 2 && (section === 'chorus' || section === 'finale') && (step16 === 4 || step16 === 12)) {
      this.playClap(time, 0.09, false);
    }

    switch (kit) {
      case 'taiko_rock': {
        if (step16 === 0 || step16 === 6 || step16 === 8) this.playTaiko(time, 0.28 * energy);
        if (step16 === 4 || step16 === 12) this.playSnare(time, 0.17 * energy);
        if (step16 % 2 === 0) this.playHat(time, step16 === 14, 0.055 * energy);
        if (step16 === 2 || step16 === 10) this.playWoodblock(time, 980, 0.07);
        break;
      }
      case 'funk': {
        if (step16 === 0 || step16 === 7 || step16 === 10) this.playKick(time, 0.25 * energy);
        if (step16 === 4 || step16 === 12) this.playSnare(time, 0.16 * energy);
        if (stageId >= 2 && (step16 === 9 || step16 === 15)) this.playSnare(time, 0.06);
        this.playHat(time, step16 === 14, step16 % 2 === 0 ? 0.058 : 0.03);
        break;
      }
      case 'brass_march': {
        if (step16 === 0 || step16 === 8) this.playKick(time, 0.25 * energy);
        if (step16 === 4 || step16 === 12 || (stageId >= 2 && step16 === 14)) {
          this.playSnare(time, step16 === 14 ? 0.09 : 0.16 * energy);
        }
        if (step16 % 4 === 2) this.playHat(time, false, 0.055);
        if (step16 === 0 && barInPhrase === 0) this.playHat(time, true, 0.07);
        break;
      }
      case 'festival_jazz': {
        if (step16 === 0 || step16 === 8) this.playKick(time, 0.23 * energy);
        if (step16 === 0 || step16 === 4 || step16 === 6 || step16 === 8 || step16 === 12 || step16 === 14) {
          this.playHat(time, step16 === 6 || step16 === 14, 0.062);
        }
        if (step16 === 4 || step16 === 12) this.playRim(time, 0.13 * energy);
        if (step16 === 10) this.playWoodblock(time, 880, 0.06);
        break;
      }
      case 'bossa': {
        if (step16 === 0 || step16 === 6 || step16 === 8 || step16 === 14) this.playKick(time, 0.2);
        if (step16 === 0 || step16 === 3 || step16 === 6 || step16 === 10 || step16 === 12) {
          this.playRim(time, 0.11);
        }
        this.playShaker(time, step16 % 2 === 0 ? 0.045 : 0.025);
        break;
      }
      case 'samba': {
        if (step16 === 0 || step16 === 6 || step16 === 8 || step16 === 14) this.playTaiko(time, 0.24 * energy);
        if (step16 === 4 || step16 === 12) this.playSnare(time, 0.14);
        if (step16 === 0 || step16 === 3 || step16 === 6 || step16 === 10 || step16 === 12) {
          this.playWoodblock(time, step16 % 6 === 0 ? 1120 : 840, 0.085);
        }
        this.playShaker(time, step16 % 2 === 0 ? 0.055 : 0.03);
        break;
      }
      case 'island': {
        if (step16 === 0 || step16 === 8) this.playKick(time, 0.22);
        if (step16 === 4 || step16 === 12) this.playRim(time, 0.14);
        if (step16 % 4 === 2) this.playShaker(time, 0.06);
        if (step16 === 14) this.playWoodblock(time, 1020, 0.075);
        break;
      }
      case 'remix': {
        if (step16 % 4 === 0) this.playKick(time, 0.25 * energy);
        if (step16 === 4 || step16 === 12) {
          this.playSnare(time, 0.15 * energy);
          this.playClap(time, 0.12 * energy, false);
        }
        if (step16 % 4 === 2) this.playHat(time, true, 0.065);
        else if (stageId >= 2 && step16 % 2 === 1) this.playHat(time, false, 0.034);
        break;
      }
    }
  }

  private playLead(
    freq: number,
    dur: number,
    time: number,
    wave: OscillatorType,
    kit: DrumKitStyle,
    vol: number
  ) {
    const ctx = this.ensureContext();
    const dest = this.getMusicDest();

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.003, time);

    filter.type = 'lowpass';
    if (kit === 'island' || kit === 'bossa') {
      filter.frequency.setValueAtTime(3400, time);
      filter.frequency.exponentialRampToValueAtTime(920, time + Math.min(dur, 0.22));
    } else {
      filter.frequency.setValueAtTime(800, time);
      filter.frequency.exponentialRampToValueAtTime(3400, time + 0.045);
      filter.frequency.exponentialRampToValueAtTime(1650, time + dur);
    }

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    if (this.delayIn) gain.connect(this.delayIn);

    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur + 0.02);
    osc2.stop(time + dur + 0.02);
  }

  private playArp(freq: number, dur: number, time: number, vol: number) {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(this.getMusicDest());
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playChord(
    notes: string[],
    dur: number,
    time: number,
    wave: OscillatorType,
    vol: number,
    pitchMult: number
  ) {
    const ctx = this.ensureContext();
    const dest = this.getMusicDest();

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2000, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    filter.connect(gain);
    gain.connect(dest);
    if (this.delayIn) gain.connect(this.delayIn);

    notes.forEach((n) => {
      const f = NOTE_FREQ[n];
      if (!f) return;
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(f * pitchMult, time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    });
  }

  private playBass(freq: number, dur: number, time: number, slap: boolean) {
    const ctx = this.ensureContext();
    const dest = this.getMusicDest();

    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = slap ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(slap ? 1150 : 580, time);
    filter.frequency.exponentialRampToValueAtTime(250, time + dur);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.16, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start(time);
    sub.start(time);
    osc.stop(time + dur + 0.02);
    sub.stop(time + dur + 0.02);
  }

  private playKick(time: number, vol = 0.24) {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
    osc.connect(gain);
    gain.connect(this.getMusicDest());
    osc.start(time);
    osc.stop(time + 0.16);
  }

  private playTaiko(time: number, vol = 0.26, toSfx = false) {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(122, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.22);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.26);
    osc.connect(gain);
    gain.connect(toSfx ? this.getSfxDest() : this.getMusicDest());
    osc.start(time);
    osc.stop(time + 0.27);
  }

  private playTom(time: number, startFreq: number, vol = 0.16) {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.52, time + 0.14);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
    osc.connect(gain);
    gain.connect(this.getMusicDest());
    osc.start(time);
    osc.stop(time + 0.17);
  }

  private playSnare(time: number, vol = 0.15) {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, time);
    osc.frequency.exponentialRampToValueAtTime(95, time + 0.08);
    og.gain.setValueAtTime(vol * 0.65, time);
    og.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
    osc.connect(og);
    og.connect(this.getMusicDest());
    osc.start(time);
    osc.stop(time + 0.1);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'highpass';
      bp.frequency.setValueAtTime(1350, time);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.72, time);
      ng.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.getMusicDest());
      src.start(time);
      src.stop(time + 0.12);
    }
  }

  private playClap(time: number, vol = 0.16, toSfx = true) {
    if (!this.noiseBuffer) return;
    const ctx = this.ensureContext();
    const dest = toSfx ? this.getSfxDest() : this.getMusicDest();
    [0, 0.015, 0.03].forEach((offset, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, time + offset);
      bp.Q.setValueAtTime(1.4, time + offset);
      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 2 ? vol : vol * 0.65, time + offset);
      g.gain.exponentialRampToValueAtTime(0.001, time + offset + (idx === 2 ? 0.13 : 0.032));
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(time + offset);
      src.stop(time + offset + 0.14);
    });
  }

  private playHat(time: number, open = false, vol = 0.055) {
    if (!this.noiseBuffer) return;
    const ctx = this.ensureContext();
    const dur = open ? 0.13 : 0.04;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6200, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.getMusicDest());
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  private playShaker(time: number, vol = 0.04) {
    if (!this.noiseBuffer) return;
    const ctx = this.ensureContext();
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4800, time);
    bp.Q.setValueAtTime(2.5, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.getMusicDest());
    src.start(time);
    src.stop(time + 0.05);
  }

  private playRim(time: number, vol = 0.12) {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(860, time);
    osc.frequency.exponentialRampToValueAtTime(420, time + 0.035);
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
    osc.connect(g);
    g.connect(this.getMusicDest());
    osc.start(time);
    osc.stop(time + 0.05);
  }

  private playWoodblock(time: number, freq = 950, vol = 0.09, toSfx = false) {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, time + 0.055);
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
    osc.connect(g);
    g.connect(toSfx ? this.getSfxDest() : this.getMusicDest());
    osc.start(time);
    osc.stop(time + 0.07);
  }

  // =====================================================================
  // ミニゲームごとのタイミング効果音＆大音量「はいっ！」合いの手
  // =====================================================================

  /** ボール・花火・たこ焼きなどお題が始まる瞬間の音 */
  public playMinigameLaunch(theme: MinigameTheme, variant: TargetVariant | boolean = 'normal') {
    const ctx = this.ensureContext();
    const t = ctx.currentTime + 0.006;
    const isFast = variant === true || variant === 'fast';
    const v: TargetVariant = typeof variant === 'boolean' ? (variant ? 'fast' : 'normal') : variant;

    switch (theme) {
      case 'fireworks': {
        if (v === 'firework_ignite') {
          // 点火カチッ！＋シュッと導火線音
          this.playWoodblock(t, 1180, 0.3, true);
          this.playSfxNote(523.25, 0.11, 'triangle', 0.26, 0);
        } else if (v === 'firework_rapid') {
          // スターマイン連続準備
          this.playWoodblock(t, 1340, 0.24, true);
          this.playSfxNote(659.25, 0.08, 'sine', 0.24, 0.02);
        } else {
          // ヒュ〜ッ！と打ち上げ上昇音
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(340, t);
          osc.frequency.exponentialRampToValueAtTime(isFast ? 1240 : 880, t + 0.24);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.24, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
          osc.connect(g);
          g.connect(this.getSfxDest());
          osc.start(t);
          osc.stop(t + 0.27);
        }
        break;
      }
      case 'baseball': {
        if (v === 'curve') {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(440, t);
          osc.frequency.exponentialRampToValueAtTime(740, t + 0.14);
          osc.frequency.exponentialRampToValueAtTime(390, t + 0.34);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.32, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
          osc.connect(g);
          g.connect(this.getSfxDest());
          osc.start(t);
          osc.stop(t + 0.37);
          break;
        }
        if (this.noiseBuffer) {
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(900, t);
          bp.frequency.exponentialRampToValueAtTime(2600, t + 0.14);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.28, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
          src.connect(bp);
          bp.connect(g);
          g.connect(this.getSfxDest());
          src.start(t);
          src.stop(t + 0.17);
        }
        this.playSfxNote(isFast ? 784 : 587.33, 0.12, 'triangle', 0.28, 0);
        break;
      }
      case 'shinkansen': {
        // すれ違い発車チャイム
        this.playSfxNote(isFast ? 880 : 659.25, 0.09, 'sine', 0.26, 0);
        this.playSfxNote(v === 'train_far' ? 622.25 : isFast ? 1174.66 : 880.0, 0.12, 'sine', 0.28, 0.07);
        break;
      }
      case 'takoyaki': {
        if (this.noiseBuffer) {
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(3400, t);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.18, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
          src.connect(hp);
          hp.connect(g);
          g.connect(this.getSfxDest());
          src.start(t);
          src.stop(t + 0.19);
        }
        this.playWoodblock(t, 820, 0.22, true);
        break;
      }
      case 'peach': {
        if (v === 'fake_bowl') {
          this.playWoodblock(t, 420, 0.22, true);
        } else {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(360, t);
          osc.frequency.exponentialRampToValueAtTime(v === 'big_peach_1' ? 900 : 720, t + 0.12);
          g.gain.setValueAtTime(0.24, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
          osc.connect(g);
          g.connect(this.getSfxDest());
          osc.start(t);
          osc.stop(t + 0.15);
        }
        break;
      }
      case 'udon': {
        this.playWoodblock(t, 920, 0.3, true);
        this.playTaiko(t, 0.22, true);
        break;
      }
      case 'coconut': {
        this.playWoodblock(t, 760, 0.24, true);
        break;
      }
    }
  }

  /** 四国うどん大将のお手本トントン音（ステップごとに少しピッチ変化） */
  public playUdonChefCue(stepIdx: number, totalSteps: number) {
    const ctx = this.ensureContext();
    const t = ctx.currentTime;
    const isLast = stepIdx >= totalSteps - 1;
    this.playWoodblock(t, isLast ? 1160 : 880 + stepIdx * 70, 0.32, true);
    this.playTaiko(t, isLast ? 0.3 : 0.2, true);
    if (isLast) {
      this.playSfxNote(880, 0.09, 'triangle', 0.26, 0);
    }
  }

  /** 花火ホールドチャージ開始音 */
  public playFireworkCharge() {
    const ctx = this.ensureContext();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(660, t + 0.32);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(g);
    g.connect(this.getSfxDest());
    osc.start(t);
    osc.stop(t + 0.36);
  }

  /** たこ焼きウェーブ：店員が左から順番に返す「クルッ！」音 */
  public playTakoyakiAiFlip(stepIdx: number) {
    const pitches = [659.25, 783.99, 880.0];
    const f = pitches[stepIdx % pitches.length];
    this.playWoodblock(this.ensureContext().currentTime, 980 + stepIdx * 110, 0.25, true);
    this.playSfxNote(f, 0.09, 'triangle', 0.28, 0);
  }

  /** シーサーダンスの「言葉ごと」フォルマントかけ声キュー */
  public playShisaSyllableCue(syllable: string, stepIdx: number) {
    const ctx = this.ensureContext();
    const t = ctx.currentTime + 0.004;
    const okinawaScale = [523.25, 659.25, 698.46, 783.99, 987.77, 1046.5];
    const pitch = okinawaScale[stepIdx % okinawaScale.length];

    if (syllable.includes('イ') || syllable.includes('チ') || syllable.includes('リ')) {
      this.playFormantSyllable(t, 440, 520, 320, 2250, 0.13, 0.44);
      this.playSfxNote(pitch, 0.09, 'sine', 0.26, 0);
    } else if (syllable.includes('ヤ') || syllable.includes('バ')) {
      this.playFormantSyllable(t, 490, 580, 760, 1450, 0.13, 0.48);
      this.playSfxNote(pitch * 1.12, 0.09, 'sine', 0.28, 0);
    } else if (syllable.includes('ヨ')) {
      this.playFormantSyllable(t, 520, 620, 520, 1020, 0.16, 0.5);
      this.playClap(t, 0.28, true);
      this.playSfxNote(1046.5, 0.13, 'triangle', 0.3, 0);
    } else if (syllable.includes('サ') || syllable.includes('ハ')) {
      this.playFormantSyllable(t, 540, 660, 820, 1300, 0.15, 0.5);
      this.playClap(t, 0.24, true);
      this.playSfxNote(pitch * 1.25, 0.11, 'triangle', 0.28, 0);
    } else {
      this.playSfxNote(pitch, 0.1, 'sine', 0.26, 0);
      this.playWoodblock(t, 880 + stepIdx * 90, 0.22, true);
    }
  }

  /** 後方互換用ラッパー */
  public playShisaPoseCue(stepIdx: number) {
    const fallback = ['イー', 'ヤー', 'サー'];
    this.playShisaSyllableCue(fallback[stepIdx % 3], stepIdx);
  }

  /** ハズレを見逃し成功したときの「ピロリン♪」 */
  public playDodgeSuccess() {
    this.playSfxNote(783.99, 0.08, 'sine', 0.28, 0);
    this.playSfxNote(1046.5, 0.15, 'sine', 0.3, 0.06);
  }

  /** デカ桃1回目ヒットの「パキッ！」音 */
  public playPeachCrack() {
    const ctx = this.ensureContext();
    const t = ctx.currentTime;
    this.playWoodblock(t, 1280, 0.34, true);
    this.playSfxNote(783.99, 0.1, 'triangle', 0.32, 0);
  }

  /** 新幹線がトンネルに吸い込まれる瞬間の「ヒュゥ〜ッ」音 */
  public playTunnelEnter() {
    const ctx = this.ensureContext();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.24);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g);
    g.connect(this.getSfxDest());
    osc.start(t);
    osc.stop(t + 0.27);
  }

  /** 次の拍がヒットだ！を知らせる大音量「ハ・イッ！」 */
  public playHaiCue() {
    const ctx = this.ensureContext();
    const t = ctx.currentTime + 0.006;

    this.playFormantSyllable(t, 370, 460, 820, 1400, 0.09, 0.48);
    this.playFormantSyllable(t + 0.08, 540, 770, 640, 2300, 0.2, 0.58);

    this.playClap(t, 0.36, true);
    this.playClap(t + 0.08, 0.45, true);
    this.playSfxNote(1046.5, 0.18, 'triangle', 0.36, 0.08);
    this.playWoodblock(t + 0.08, 1380, 0.26, true);
  }

  /** 「セ・ノッ！」の事前合図 */
  public playSenoCue() {
    const ctx = this.ensureContext();
    const t = ctx.currentTime + 0.006;
    this.playFormantSyllable(t, 390, 440, 650, 1750, 0.1, 0.42);
    this.playFormantSyllable(t + 0.14, 530, 680, 620, 1300, 0.16, 0.5);
    this.playClap(t + 0.14, 0.34, true);
    this.playSfxNote(880, 0.13, 'triangle', 0.28, 0.14);
  }

  /** ミニゲーム別の爽快ヒット音＆ズッコケミス音 */
  public playMinigameHit(theme: MinigameTheme, kind: JudgeKind, combo = 0) {
    const ctx = this.ensureContext();
    const t = ctx.currentTime;

    if (kind === 'miss') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.exponentialRampToValueAtTime(88, t + 0.24);
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(g);
      g.connect(this.getSfxDest());
      osc.start(t);
      osc.stop(t + 0.27);
      return;
    }

    const boost = Math.min(combo, 12) * 8;
    const isPerfect = kind === 'perfect';

    switch (theme) {
      case 'baseball': {
        // バットの「カキーン!!」
        this.playWoodblock(t, 1650, 0.38, true);
        this.playSfxNote(1046.5 + boost, 0.12, 'triangle', 0.38, 0);
        if (isPerfect) {
          this.playSfxNote(1318.51 + boost, 0.22, 'triangle', 0.4, 0.05);
          this.playClap(t, 0.28, true);
        }
        break;
      }
      case 'fireworks': {
        // 花火の「ドカーン！キララ〜」
        this.playTaiko(t, 0.42, true);
        this.playClap(t + 0.03, 0.34, true);
        this.playSfxNote(1046.5 + boost, 0.16, 'sine', 0.32, 0.04);
        if (isPerfect) {
          this.playSfxNote(1567.98 + boost, 0.22, 'sine', 0.32, 0.1);
        }
        break;
      }
      case 'takoyaki': {
        // クルッ！とひっくり返しポップ
        this.playWoodblock(t, 1220, 0.32, true);
        this.playSfxNote(880 + boost, 0.1, 'triangle', 0.34, 0.02);
        if (isPerfect) {
          this.playSfxNote(1174.66 + boost, 0.18, 'triangle', 0.36, 0.07);
        }
        break;
      }
      case 'shinkansen': {
        // 駅ドア「ピタッ！ピポーン♪」
        this.playSfxNote(783.99 + boost, 0.1, 'sine', 0.36, 0);
        this.playSfxNote(1046.5 + boost, 0.2, 'sine', 0.38, 0.06);
        break;
      }
      case 'peach': {
        // 「パッカーン！」
        this.playWoodblock(t, 1480, 0.34, true);
        this.playSfxNote(987.77 + boost, 0.12, 'triangle', 0.34, 0.02);
        if (isPerfect) this.playSfxNote(1318.51 + boost, 0.18, 'triangle', 0.36, 0.07);
        break;
      }
      case 'udon': {
        // 「トントン！」太鼓つき
        this.playTaiko(t, 0.34, true);
        this.playSfxNote(783.99 + boost, 0.1, 'triangle', 0.34, 0.02);
        if (isPerfect) this.playSfxNote(1046.5 + boost, 0.18, 'triangle', 0.36, 0.08);
        break;
      }
      case 'coconut': {
        // 「スポッ！」トロピカルキャッチ
        this.playWoodblock(t, 1320, 0.34, true);
        this.playSfxNote(880 + boost, 0.12, 'sine', 0.34, 0.02);
        if (isPerfect) this.playSfxNote(1318.51 + boost, 0.2, 'sine', 0.36, 0.07);
        break;
      }
    }
  }

  public playCheerCue() {
    const ctx = this.ensureContext();
    const t = ctx.currentTime + 0.008;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1650, t);
    osc.frequency.linearRampToValueAtTime(2280, t + 0.14);
    osc.frequency.linearRampToValueAtTime(1950, t + 0.26);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.26, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g);
    g.connect(this.getSfxDest());
    osc.start(t);
    osc.stop(t + 0.29);

    this.playClap(t + 0.04, 0.38, true);
    this.playSfxNote(1046.5, 0.14, 'triangle', 0.3, 0.06);
    this.playSfxNote(1318.51, 0.18, 'triangle', 0.3, 0.13);
  }

  private playFormantSyllable(
    startTime: number,
    fStart: number,
    fEnd: number,
    formant1: number,
    formant2: number,
    dur: number,
    vol: number
  ) {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(fStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(fEnd, startTime + dur * 0.85);

    const b1 = ctx.createBiquadFilter();
    b1.type = 'bandpass';
    b1.frequency.setValueAtTime(formant1, startTime);
    b1.Q.setValueAtTime(3.8, startTime);

    const b2 = ctx.createBiquadFilter();
    b2.type = 'bandpass';
    b2.frequency.setValueAtTime(formant2, startTime);
    b2.Q.setValueAtTime(4.5, startTime);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    osc.connect(b1);
    osc.connect(b2);
    b1.connect(g);
    b2.connect(g);
    g.connect(this.getSfxDest());

    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  public playSyncSuccess() {
    this.playSfxNote(783.99, 0.1, 'triangle', 0.36, 0);
    this.playSfxNote(1046.5, 0.14, 'triangle', 0.38, 0.05);
    this.playSfxNote(1318.51, 0.24, 'triangle', 0.4, 0.11);
    this.playClap(this.ensureContext().currentTime, 0.38, true);
  }

  public playFeverTap(hitIndex: number) {
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
    const f = pentatonic[hitIndex % pentatonic.length];
    this.playSfxNote(f, 0.14, 'triangle', 0.34, 0);
    this.playTaiko(this.ensureContext().currentTime, 0.3, true);
    if (hitIndex % 4 === 0) {
      this.playClap(this.ensureContext().currentTime, 0.28, true);
    }
  }

  public playUiTap() {
    this.playSfxNote(659.25, 0.08, 'triangle', 0.22, 0);
  }

  public playStageClearFanfare(stars: number) {
    const notes =
      stars === 3
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this.playSfxNote(f, idx === notes.length - 1 ? 0.42 : 0.14, 'triangle', 0.34, idx * 0.1);
    });
    if (stars === 3) {
      this.playCheerCue();
    }
  }

  private playSfxNote(freq: number, dur: number, wave: OscillatorType, vol: number, delay = 0) {
    const ctx = this.ensureContext();
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.getSfxDest());
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}

export const musicEngine = new MusicEngine();
