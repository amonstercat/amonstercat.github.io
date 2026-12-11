/* 6-track dual-deck Apple Music–style staggered perceptual crossfade engine with scrubbing */
(() => {
  'use strict';

  const MASTER_GAIN = 0.82;
  const PLAY_FADE_MS = 2400;
  const PAUSE_FADE_MS = 650;
  const MANUAL_XFADE_MS = 4000;
  const AUTO_XFADE_MS = 10000;
  const AUTO_FADE_LEAD_SEC = 11.5;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  /* Perceptual dB-calibrated crossfade curves:
   * - Outgoing drops smoothly and steeply into silence ("逐渐锐减"): (1 - t)^2.4
   * - Incoming enters after a slight breath and swells gently from whisper-soft ("慢慢变大"): u^2.1
   */
  function outgoingCurve(t) {
    return Math.pow(clamp(1 - t, 0, 1), 2.4);
  }

  function incomingCurve(t) {
    const u = clamp((t - 0.08) / 0.92, 0, 1);
    return Math.pow(u, 2.1);
  }

  class ContinuousMixBGM {
    constructor(tracks, onUpdate) {
      this.tracks = tracks || [];
      this.onUpdate = onUpdate || (() => {});

      this.decks = [null, null];
      this.deckTrack = [-1, -1];
      this.deckSrcIdx = [0, 0];
      this.primed = [false, false];

      this.activeSlot = 0;
      this.trackIdx = 0;
      this.playing = false;
      this.loading = false;
      this.mixing = false;
      this.scrubbing = false;
      this.currentTime = 0;
      this.duration = this.tracks[0]?.duration || 0;
      this.volume = MASTER_GAIN;

      this.rafId = 0;
      this.pollId = 0;
      this.fadeToken = 0;
      this.mixSeq = 0;
      this.lastEmitAt = 0;
      this.initialized = false;
    }

    get currentTrack() {
      return this.tracks[this.trackIdx] || null;
    }

    get activeDeck() {
      return this.decks[this.activeSlot];
    }

    get standbySlot() {
      return 1 - this.activeSlot;
    }

    emit(force = false) {
      const now = performance.now();
      if (!force && now - this.lastEmitAt < 110) return;
      this.lastEmitAt = now;
      const dur = this.duration || this.currentTrack?.duration || 0;
      this.onUpdate({
        playing: this.playing,
        loading: this.loading,
        mixing: this.mixing,
        trackIndex: this.trackIdx,
        track: this.currentTrack,
        currentTime: this.currentTime,
        duration: dur,
        progress: dur > 0 ? clamp(this.currentTime / dur, 0, 1) : 0
      });
    }

    initDecks() {
      if (this.initialized) return;
      this.initialized = true;

      for (let slot = 0; slot < 2; slot++) {
        const audio = new Audio();
        audio.preload = 'auto';
        audio.playsInline = true;
        audio.volume = 0;

        audio.addEventListener('error', () => {
          this.tryFallbackSource(slot);
        });

        audio.addEventListener('ended', () => {
          if (this.playing && slot === this.activeSlot && !this.mixing) {
            this.crossfadeTo((this.trackIdx + 1) % this.tracks.length, MANUAL_XFADE_MS);
          }
        });

        this.decks[slot] = audio;
      }

      this.loadTrackIntoSlot(0, 0);
      if (this.tracks.length > 1) {
        this.loadTrackIntoSlot(1, 1);
      }
    }

    loadTrackIntoSlot(slot, trackIdx, srcIdx = 0) {
      const audio = this.decks[slot];
      const track = this.tracks[trackIdx];
      if (!audio || !track || !track.sources?.[srcIdx]) return;
      if (this.deckTrack[slot] === trackIdx && this.deckSrcIdx[slot] === srcIdx && audio.src) {
        return;
      }
      this.deckTrack[slot] = trackIdx;
      this.deckSrcIdx[slot] = srcIdx;
      audio.src = track.sources[srcIdx];
      audio.load();
    }

    tryFallbackSource(slot) {
      const tIdx = this.deckTrack[slot];
      const track = this.tracks[tIdx];
      if (!track || !track.sources) return false;
      const nextSrc = (this.deckSrcIdx[slot] || 0) + 1;
      if (nextSrc >= track.sources.length) return false;

      this.loadTrackIntoSlot(slot, tIdx, nextSrc);
      if (this.playing && (slot === this.activeSlot || this.mixing)) {
        this.decks[slot].play().catch(() => {});
      }
      return true;
    }

    prewarm() {
      this.initDecks();
    }

    setSlotVolume(slot, gain01) {
      const a = this.decks[slot];
      if (a) a.volume = clamp(gain01, 0, 1);
    }

    getSlotTiming(slot) {
      const a = this.decks[slot];
      const tIdx = this.deckTrack[slot];
      if (!a) return { current: 0, duration: 0, playing: false };
      const dur = Number.isFinite(a.duration) && a.duration > 0
        ? a.duration
        : (this.tracks[tIdx]?.duration || 0);
      return {
        current: a.currentTime || 0,
        duration: dur,
        playing: !a.paused && !a.ended
      };
    }

    /* Wait until incoming deck actually starts delivering audio samples before fading out outgoing deck */
    waitForAudioFlow(audio, timeoutMs = 2600) {
      return new Promise((resolve) => {
        if (!audio) { resolve(); return; }
        if (!audio.paused && audio.readyState >= 3 && audio.currentTime > 0.02) {
          resolve();
          return;
        }
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          clearInterval(check);
          audio.removeEventListener('playing', onPlaying);
          resolve();
        };
        const onPlaying = () => {
          if (audio.readyState >= 3) done();
        };
        audio.addEventListener('playing', onPlaying);
        const check = setInterval(() => {
          if (!audio.paused && audio.readyState >= 3 && audio.currentTime > 0.01) done();
        }, 40);
        const timer = setTimeout(done, timeoutMs);
      });
    }

    animateGain(durationMs, onStep, onDone) {
      cancelAnimationFrame(this.rafId);
      const token = ++this.fadeToken;
      const start = performance.now();
      const step = (now) => {
        if (token !== this.fadeToken) return;
        const t = clamp((now - start) / Math.max(1, durationMs), 0, 1);
        onStep(t);
        if (t < 1) {
          this.rafId = requestAnimationFrame(step);
        } else if (onDone) {
          onDone();
        }
      };
      this.rafId = requestAnimationFrame(step);
    }

    async toggle() {
      if (this.loading) return;
      if (this.playing) this.pause();
      else await this.play();
    }

    async play(isAutoAttempt = false) {
      if (this.playing || !this.tracks.length) return { ok: true, blocked: false };
      this.initDecks();

      const slot = this.activeSlot;
      const standby = this.standbySlot;
      this.loadTrackIntoSlot(slot, this.trackIdx);

      this.loading = true;
      this.emit(true);

      const deck = this.decks[slot];
      deck.muted = false;
      deck.volume = 0;

      // Silently unlock standby deck inside a real user gesture so future auto-crossfades never block
      if (!isAutoAttempt) {
        const standbyDeck = this.decks[standby];
        if (standbyDeck && !this.primed[standby]) {
          this.primed[standby] = true;
          standbyDeck.muted = true;
          standbyDeck.volume = 0;
          const p = standbyDeck.play();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              if (this.activeSlot !== standby && !this.mixing) {
                standbyDeck.pause();
                try { standbyDeck.currentTime = 0; } catch {}
              }
              standbyDeck.muted = false;
            }).catch(() => {
              this.primed[standby] = false;
              standbyDeck.muted = false;
            });
          }
        }
      }

      try {
        await deck.play();
      } catch (err) {
        if (err && err.name === 'NotAllowedError') {
          this.loading = false;
          this.playing = false;
          this.emit(true);
          return { ok: false, blocked: true };
        }
        if (this.tryFallbackSource(slot)) {
          try {
            await deck.play();
          } catch (err2) {
            this.loading = false;
            this.playing = false;
            this.emit(true);
            return { ok: false, blocked: err2?.name === 'NotAllowedError' };
          }
        } else {
          this.loading = false;
          this.playing = false;
          this.emit(true);
          return { ok: false, blocked: false };
        }
      }

      await this.waitForAudioFlow(deck, 1800);

      this.primed[slot] = true;
      this.loading = false;
      this.playing = true;
      this.mixing = false;

      // Perceptual swell-in on Play
      this.animateGain(PLAY_FADE_MS, (t) => {
        this.setSlotVolume(slot, Math.pow(t, 1.9) * this.volume);
      });

      this.startMonitor();
      this.emit(true);
      return { ok: true, blocked: false };
    }

    pause() {
      if (!this.playing) return;
      this.mixSeq++;
      this.playing = false;
      this.mixing = false;
      this.stopMonitor();

      const s0 = this.activeSlot;
      const s1 = this.standbySlot;
      const v0 = this.decks[s0]?.volume ?? this.volume;
      const v1 = this.decks[s1]?.volume ?? 0;

      this.animateGain(
        PAUSE_FADE_MS,
        (t) => {
          const factor = Math.pow(1 - t, 2.2);
          this.setSlotVolume(s0, v0 * factor);
          this.setSlotVolume(s1, v1 * factor);
        },
        () => {
          this.decks.forEach((a) => {
            if (a) a.pause();
          });
        }
      );
      this.emit(true);
    }

    seek(ratio01) {
      this.initDecks();
      const r = clamp(ratio01, 0, 0.998);
      const slot = this.activeSlot;
      const deck = this.decks[slot];
      if (!deck) return;

      if (this.mixing) {
        this.mixSeq++;
        cancelAnimationFrame(this.rafId);
        this.fadeToken++;
        this.mixing = false;
        const other = this.decks[this.standbySlot];
        if (other) {
          other.pause();
          other.volume = 0;
        }
        deck.volume = this.playing ? this.volume : 0;
      }

      const dur = Number.isFinite(deck.duration) && deck.duration > 0
        ? deck.duration
        : (this.currentTrack?.duration || 0);
      if (dur > 0) {
        const target = r * dur;
        try { deck.currentTime = target; } catch {}
        this.currentTime = target;
        this.duration = dur;
        this.emit(true);
      }
    }

    next() {
      this.selectTrack((this.trackIdx + 1) % this.tracks.length);
    }

    prev() {
      if (this.playing && this.currentTime > 5 && !this.mixing) {
        this.seek(0);
        return;
      }
      this.selectTrack((this.trackIdx - 1 + this.tracks.length) % this.tracks.length);
    }

    selectTrack(nextTrackIdx) {
      this.initDecks();
      const target = ((nextTrackIdx % this.tracks.length) + this.tracks.length) % this.tracks.length;
      if (!this.playing) {
        this.trackIdx = target;
        this.currentTime = 0;
        this.duration = this.tracks[target]?.duration || 0;
        this.loadTrackIntoSlot(this.activeSlot, target);
        this.emit(true);
        this.play();
        return;
      }
      if (target === this.trackIdx && !this.mixing) {
        this.seek(0);
        return;
      }
      this.crossfadeTo(target, MANUAL_XFADE_MS);
    }

    async crossfadeTo(nextTrackIdx, durationMs) {
      if (!this.tracks.length) return;
      const seq = ++this.mixSeq;
      const fromSlot = this.activeSlot;
      const toSlot = this.standbySlot;
      const outDeck = this.decks[fromSlot];
      const inDeck = this.decks[toSlot];
      if (!outDeck || !inDeck) return;

      this.mixing = true;
      this.loadTrackIntoSlot(toSlot, nextTrackIdx);

      // Keep inDeck completely silent while buffering & starting playback!
      inDeck.muted = false;
      inDeck.volume = 0;
      try { inDeck.currentTime = 0; } catch {}

      try {
        await inDeck.play();
      } catch {
        if (this.tryFallbackSource(toSlot)) {
          try { await inDeck.play(); } catch {}
        }
      }

      // CRITICAL: wait until incoming track is genuinely flowing audio before tapering outgoing track
      await this.waitForAudioFlow(inDeck, 2600);
      if (seq !== this.mixSeq || !this.playing) return;

      const outStartVol = outDeck.volume > 0.05 ? outDeck.volume : this.volume;
      const xfadeMs = durationMs || this.tracks[this.trackIdx]?.crossfadeMs || AUTO_XFADE_MS;
      const nextTrackObj = this.tracks[nextTrackIdx];

      this.emit(true);

      this.animateGain(
        xfadeMs,
        (t) => {
          if (seq !== this.mixSeq) return;
          const outGain = outgoingCurve(t) * outStartVol;
          const inGain = incomingCurve(t) * this.volume;
          this.setSlotVolume(fromSlot, outGain);
          this.setSlotVolume(toSlot, inGain);

          // Update displayed track cleanly at the crossover midpoint
          if (t >= 0.45 && this.trackIdx !== nextTrackIdx) {
            this.trackIdx = nextTrackIdx;
            this.activeSlot = toSlot;
            this.currentTime = inDeck.currentTime || 0;
            this.duration = (Number.isFinite(inDeck.duration) && inDeck.duration > 0)
              ? inDeck.duration
              : (nextTrackObj?.duration || 0);
            this.emit(true);
          }
        },
        () => {
          if (seq !== this.mixSeq) return;
          outDeck.pause();
          try { outDeck.currentTime = 0; } catch {}
          this.setSlotVolume(fromSlot, 0);
          this.setSlotVolume(toSlot, this.volume);
          this.trackIdx = nextTrackIdx;
          this.activeSlot = toSlot;
          this.mixing = false;
          // Pre-buffer the next song immediately into the free deck so future auto-mix has zero buffering wait
          const upcoming = (nextTrackIdx + 1) % this.tracks.length;
          this.loadTrackIntoSlot(fromSlot, upcoming);
          this.emit(true);
        }
      );
    }

    startMonitor() {
      this.stopMonitor();
      this.pollId = setInterval(() => {
        if (!this.playing) return;
        const slot = this.activeSlot;
        const { current, duration } = this.getSlotTiming(slot);
        if (!this.scrubbing && duration > 0) {
          this.currentTime = current;
          this.duration = duration;
          this.emit(false);

          const upcoming = (this.trackIdx + 1) % this.tracks.length;
          if (!this.mixing && current > 8 && this.deckTrack[this.standbySlot] !== upcoming) {
            this.loadTrackIntoSlot(this.standbySlot, upcoming);
          }

          const remaining = duration - current;
          const isShortFallback = duration < 45;
          const lead = isShortFallback
            ? Math.min(6.0, duration * 0.24)
            : (this.tracks[this.trackIdx]?.fadeLead || AUTO_FADE_LEAD_SEC);
          const xfadeMs = isShortFallback
            ? 5000
            : (this.tracks[this.trackIdx]?.crossfadeMs || AUTO_XFADE_MS);

          if (!this.mixing && current > 2.5 && remaining <= lead) {
            this.crossfadeTo(upcoming, xfadeMs);
          }
        }
      }, 120);
    }

    stopMonitor() {
      if (this.pollId) {
        clearInterval(this.pollId);
        this.pollId = 0;
      }
    }
  }

  window.ContinuousMixBGM = ContinuousMixBGM;
})();
