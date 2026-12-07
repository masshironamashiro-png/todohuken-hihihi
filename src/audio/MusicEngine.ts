import { DrumKitStyle, JudgeKind, SongSectionName, SongSpec } from '../types/game';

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
  private voiceEnabled = true;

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

      // Music bus slightly compressed & balanced so cues & voice shine cleanly
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.setValueAtTime(0.76, this.ctx.currentTime);
      this.musicBus.connect(comp);

      // Cue / SFX bus punchy & loud!
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.setValueAtTime(1.18, this.ctx.currentTime);
      this.sfxBus.connect(this.masterGain);

      // Warm echo bus
      this.delayIn = this.ctx.createGain();
      this.delayIn.gain.setValueAtTime(0.2, this.ctx.currentTime);
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.setValueAtTime(0.21, this.ctx.currentTime);
      const fb = this.ctx.createGain();
      fb.gain.setValueAtTime(0.22, this.ctx.currentTime);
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
    if (mute) {
      this.cancelSpeech();
    }
  }

  public getMuted(): boolean {
    return this.muted;
  }

  public setVoiceEnabled(enabled: boolean) {
    this.voiceEnabled = enabled;
    if (!enabled) {
      this.cancelSpeech();
    }
  }

  public getVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  public warmupSpeech() {
    if (!this.voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const uttr = new SpeechSynthesisUtterance('');
      uttr.lang = 'ja-JP';
      uttr.volume = 0;
      window.speechSynthesis.speak(uttr);
    } catch {
      // Ignore speech synthesis errors on restricted devices
    }
  }

  public speakJapanese(text: string, rate = 1.15) {
    if (this.muted || !this.voiceEnabled) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const uttr = new SpeechSynthesisUtterance(text);
      uttr.lang = 'ja-JP';
      uttr.rate = rate;
      uttr.pitch = 1.15;
      uttr.volume = 1.0;
      window.speechSynthesis.speak(uttr);
    } catch {
      // Safe fallback
    }
  }

  public cancelSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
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
    this.cancelSpeech();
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

    // Stage 4 Finale modulates UP +2 semitones for thrilling climax!
    const pitchMult = stageId === 4 && section === 'finale' ? 1.122462 : 1.0;

    // 1. Drums (arranged per stageId!)
    this.scheduleDrumStep(song.drumKit, stageId, step16, barInPhrase, section, time);

    // 2. Bass
    const bassNote = pattern.bass[patIdx];
    if (bassNote && bassNote !== '-' && NOTE_FREQ[bassNote]) {
      // Stage 1 plays cleaner half-rate bass; Stage 2+ plays full groovy bassline
      if (stageId > 1 || step16 % 4 === 0) {
        this.playBass(
          NOTE_FREQ[bassNote] * pitchMult,
          step16Sec * (stageId === 1 ? 3.2 : 1.85),
          time,
          song.drumKit === 'funk' || stageId >= 3
        );
      }
    }

    // 3. Harmony / Chords (Stage 1 softer; Stage 2+ full; Stage 4 adds sparkling 16th arpeggio!)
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

    // Stage 4 Hyper Arpeggio Sparkle using nearest previous chord!
    if (stageId === 4 && step16 % 2 === 1) {
      const arpChord = this.findNearestChord(pattern.harmony, patIdx);
      if (arpChord) {
        const arpNote = arpChord[stepIdx % arpChord.length];
        if (NOTE_FREQ[arpNote]) {
          this.playArp(NOTE_FREQ[arpNote] * 2 * pitchMult, step16Sec * 0.9, time, 0.038);
        }
      }
    }

    // 4. Melody Lead (Arranged instrument per stageId!)
    const melNote = pattern.melody[patIdx];
    if (melNote && melNote !== '-' && NOTE_FREQ[melNote]) {
      let holdSteps = 1;
      for (let k = 1; k <= 3; k++) {
        if (pattern.melody[(patIdx + k) % 32] === '-') holdSteps++;
        else break;
      }
      const melDur = step16Sec * holdSteps * 0.88;
      const vol = section === 'chorus' || section === 'finale' ? 0.14 : 0.115;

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

      // Stage 3 & 4 add bright octave doubling during Chorus/Finale!
      if (stageId >= 3 && (section === 'chorus' || section === 'finale')) {
        this.playArp(NOTE_FREQ[melNote] * 2 * pitchMult, melDur * 0.75, time, 0.035);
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

    // Stage 3+ adds extra festival cowbell/woodblock groove!
    if (stageId >= 3 && (step16 === 2 || step16 === 10)) {
      this.playWoodblock(time, 1080, 0.065);
    }
    // Stage 2+ adds upbeat handclap on beat 2 & 4 in Chorus/Finale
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
  // 大音量＆気持ちいいリズム天国風 合いの手＆効果音！
  // =====================================================================

  /** 「おてほん」でタイミングをクッキリ知らせる明るいマリンバ・コール音 */
  public playCallPing(beatOffset = 0, isSync = false) {
    const ctx = this.ensureContext();
    const t = ctx.currentTime + 0.008;
    const scale = [587.33, 698.46, 880.0, 1174.66];
    const freq = scale[Math.floor(beatOffset) % scale.length];

    this.playSfxNote(freq, 0.16, 'triangle', 0.34, 0);
    this.playWoodblock(t, isSync ? 1420 : 1120, 0.2, true);
  }

  /** パワフルでよく聴こえる「ハ・イッ！」合いの手＋ダブルクラップ＋ベル */
  public playHaiCue() {
    const ctx = this.ensureContext();
    const t = ctx.currentTime + 0.008;

    // 1音節「ハ」
    this.playFormantSyllable(t, 360, 440, 820, 1380, 0.09, 0.42);
    // 2音節「イッ！」（元気よく跳ね上がる）
    this.playFormantSyllable(t + 0.085, 520, 740, 620, 2250, 0.19, 0.52);

    // 抜けるダブルクラップ＆カウベルアクセント
    this.playClap(t, 0.34, true);
    this.playClap(t + 0.085, 0.42, true);
    this.playSfxNote(1046.5, 0.18, 'triangle', 0.34, 0.085);
    this.playWoodblock(t + 0.085, 1360, 0.24, true);
  }

  /** コールやシンクロ前の「セ・ノッ！」合図 */
  public playSenoCue() {
    const ctx = this.ensureContext();
    const t = ctx.currentTime + 0.008;
    this.playFormantSyllable(t, 390, 430, 640, 1700, 0.1, 0.36);
    this.playFormantSyllable(t + 0.14, 520, 660, 600, 1250, 0.15, 0.44);
    this.playClap(t + 0.14, 0.32, true);
    this.playSfxNote(880, 0.13, 'triangle', 0.26, 0.14);
  }

  /** フィーバー突入などのホイッスル＆歓声キラキラ音 */
  public playCheerCue() {
    const ctx = this.ensureContext();
    const t = ctx.currentTime + 0.008;
    // お祭りホイッスル
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1650, t);
    osc.frequency.linearRampToValueAtTime(2280, t + 0.14);
    osc.frequency.linearRampToValueAtTime(1950, t + 0.26);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g);
    g.connect(this.getSfxDest());
    osc.start(t);
    osc.stop(t + 0.29);

    this.playClap(t + 0.04, 0.35, true);
    this.playSfxNote(1046.5, 0.14, 'triangle', 0.28, 0.06);
    this.playSfxNote(1318.51, 0.18, 'triangle', 0.28, 0.13);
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

  public playJudge(kind: JudgeKind, combo = 0) {
    const ctx = this.ensureContext();
    const t = ctx.currentTime;
    if (kind === 'perfect') {
      const pitchBoost = Math.min(combo, 12) * 8;
      this.playSfxNote(783.99 + pitchBoost, 0.09, 'triangle', 0.34, 0);
      this.playSfxNote(1046.5 + pitchBoost, 0.18, 'triangle', 0.38, 0.05);
      this.playClap(t, 0.22, true);
    } else if (kind === 'good') {
      this.playSfxNote(659.25, 0.13, 'triangle', 0.3, 0);
    } else {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(92, t + 0.22);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g);
      g.connect(this.getSfxDest());
      osc.start(t);
      osc.stop(t + 0.25);
    }
  }

  public playSyncSuccess() {
    this.playSfxNote(783.99, 0.1, 'triangle', 0.34, 0);
    this.playSfxNote(1046.5, 0.14, 'triangle', 0.36, 0.05);
    this.playSfxNote(1318.51, 0.24, 'triangle', 0.38, 0.11);
    this.playClap(this.ensureContext().currentTime, 0.35, true);
  }

  public playFeverTap(hitIndex: number) {
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
    const f = pentatonic[hitIndex % pentatonic.length];
    this.playSfxNote(f, 0.14, 'triangle', 0.32, 0);
    this.playTaiko(this.ensureContext().currentTime, 0.28, true);
    if (hitIndex % 4 === 0) {
      this.playClap(this.ensureContext().currentTime, 0.26, true);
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
      this.playSfxNote(f, idx === notes.length - 1 ? 0.42 : 0.14, 'triangle', 0.32, idx * 0.1);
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
