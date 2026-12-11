/* Dual-deck gapless continuous-mix BGM engine with equal-power sin/cos crossfade */
(() => {
  'use strict';

  const MASTER_GAIN = 0.78;
  const PLAY_FADE_MS = 2200;
  const PAUSE_FADE_MS = 550;
  const MANUAL_XFADE_MS = 2800;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  class ContinuousMixBGM {
    constructor(tracks, onUpdate) {
      this.tracks = tracks || [];
      this.onUpdate = onUpdate || (() => {});
      this.decks = [];
      this.sourceIdx = [];
      this.primed = [];

      this.activeIdx = 0;
      this.playing = false;
      this.loading = false;
      this.mixing = false;
      this.progress = 0;
      this.volume = MASTER_GAIN;

      this.rafId = 0;
      this.pollId = 0;
      this.fadeToken = 0;
      this.lastEmitAt = 0;
      this.initialized = false;
    }

    get currentTrack() {
      return this.tracks[this.activeIdx] || null;
    }

    get backend() {
      const idx = this.sourceIdx[this.activeIdx] || 0;
      return idx === 0 ? 'full' : 'fallback';
    }

    emit(force = false) {
      const now = performance.now();
      if (!force && now - this.lastEmitAt < 160) return;
      this.lastEmitAt = now;
      this.onUpdate({
        playing: this.playing,
        loading: this.loading,
        mixing: this.mixing,
        trackIndex: this.activeIdx,
        track: this.currentTrack,
        progress: this.progress,
        backend: this.backend
      });
    }

    initDecks() {
      if (this.initialized) return;
      this.initialized = true;

      this.tracks.forEach((track, slot) => {
        const audio = new Audio();
        audio.preload = 'auto';
        audio.playsInline = true;
        audio.volume = 0;
        this.sourceIdx[slot] = 0;
        this.primed[slot] = false;

        audio.addEventListener('error', () => {
          this.tryFallbackSource(slot);
        });

        audio.addEventListener('ended', () => {
          if (this.playing && slot === this.activeIdx && !this.mixing) {
            this.crossfadeTo((this.activeIdx + 1) % this.tracks.length, MANUAL_XFADE_MS);
          }
        });

        if (track.sources && track.sources[0]) {
          audio.src = track.sources[0];
        }
        this.decks[slot] = audio;
      });
    }

    tryFallbackSource(slot) {
      const track = this.tracks[slot];
      const audio = this.decks[slot];
      if (!track || !audio || !track.sources) return false;
      const nextSrcIdx = (this.sourceIdx[slot] || 0) + 1;
      if (nextSrcIdx >= track.sources.length) return false;

      this.sourceIdx[slot] = nextSrcIdx;
      audio.src = track.sources[nextSrcIdx];
      audio.load();
      if (this.playing && (slot === this.activeIdx || this.mixing)) {
        audio.play().catch(() => {});
      }
      this.emit(true);
      return true;
    }

    prewarm() {
      this.initDecks();
    }

    setDeckVolume(slot, gain01) {
      const a = this.decks[slot];
      if (a) a.volume = clamp(gain01, 0, 1);
    }

    getDeckTiming(slot) {
      const a = this.decks[slot];
      if (!a) return { current: 0, duration: 0, playing: false };
      const dur = Number.isFinite(a.duration) && a.duration > 0
        ? a.duration
        : (this.tracks[slot]?.duration || 0);
      return {
        current: a.currentTime || 0,
        duration: dur,
        playing: !a.paused && !a.ended
      };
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
      if (this.playing) {
        this.pause();
      } else {
        await this.play();
      }
    }

    async play() {
      if (this.playing || !this.tracks.length) return;
      this.initDecks();

      this.loading = true;
      this.emit(true);

      const slot = this.activeIdx;
      const deck = this.decks[slot];
      deck.volume = 0;

      // Unlock standby deck silently inside the user's Play gesture so future auto-crossfades never block on iOS/Safari
      const standby = (slot + 1) % this.tracks.length;
      const standbyDeck = this.decks[standby];
      if (standbyDeck && !this.primed[standby]) {
        this.primed[standby] = true;
        standbyDeck.muted = true;
        standbyDeck.volume = 0;
        const primePromise = standbyDeck.play();
        if (primePromise && typeof primePromise.then === 'function') {
          primePromise
            .then(() => {
              if (this.activeIdx !== standby && !this.mixing) {
                standbyDeck.pause();
                try { standbyDeck.currentTime = 0; } catch {}
              }
              standbyDeck.muted = false;
            })
            .catch(() => {
              standbyDeck.muted = false;
            });
        }
      }

      try {
        await deck.play();
      } catch {
        // If primary CDN failed to start, fall back cleanly to secondary source
        if (this.tryFallbackSource(slot)) {
          try { await deck.play(); } catch {}
        }
      }

      this.primed[slot] = true;
      this.loading = false;
      this.playing = true;
      this.mixing = false;

      // Silky equal-power fade-in
      this.animateGain(PLAY_FADE_MS, (t) => {
        this.setDeckVolume(slot, Math.sin(t * Math.PI * 0.5) * this.volume);
      });

      this.startMonitor();
      this.emit(true);
    }

    pause() {
      if (!this.playing) return;
      this.playing = false;
      this.mixing = false;
      this.stopMonitor();

      const outIdx = this.activeIdx;
      const otherIdx = (outIdx + 1) % this.tracks.length;
      const startOut = this.decks[outIdx]?.volume ?? this.volume;
      const startOther = this.decks[otherIdx]?.volume ?? 0;

      this.animateGain(
        PAUSE_FADE_MS,
        (t) => {
          const factor = Math.cos(t * Math.PI * 0.5);
          this.setDeckVolume(outIdx, startOut * factor);
          this.setDeckVolume(otherIdx, startOther * factor);
        },
        () => {
          this.decks.forEach((a) => {
            if (a) a.pause();
          });
        }
      );
      this.emit(true);
    }

    switchSide() {
      this.initDecks();
      const nextIdx = (this.activeIdx + 1) % this.tracks.length;
      if (!this.playing) {
        this.activeIdx = nextIdx;
        this.progress = 0;
        this.emit(true);
        this.play();
        return;
      }
      this.crossfadeTo(nextIdx, MANUAL_XFADE_MS);
    }

    crossfadeTo(nextIdx, durationMs) {
      if (this.mixing && nextIdx === this.activeIdx) return;
      const fromIdx = this.activeIdx;
      if (fromIdx === nextIdx) return;

      const outDeck = this.decks[fromIdx];
      const inDeck = this.decks[nextIdx];
      if (!outDeck || !inDeck) return;

      this.mixing = true;
      this.emit(true);

      inDeck.muted = false;
      inDeck.volume = 0;
      try { inDeck.currentTime = 0; } catch {}

      inDeck.play().catch(() => {
        if (this.tryFallbackSource(nextIdx)) {
          inDeck.play().catch(() => {});
        }
      });

      const fromStartVol = outDeck.volume > 0.05 ? outDeck.volume : this.volume;
      const xfadeMs = durationMs || this.tracks[fromIdx]?.crossfadeMs || 8400;

      // Equal-power sin/cos crossfade keeps perceived loudness completely seamless across the mix
      this.animateGain(
        xfadeMs,
        (t) => {
          const outGain = Math.cos(t * Math.PI * 0.5) * fromStartVol;
          const inGain = Math.sin(t * Math.PI * 0.5) * this.volume;
          this.setDeckVolume(fromIdx, outGain);
          this.setDeckVolume(nextIdx, inGain);
          if (t >= 0.48 && this.activeIdx !== nextIdx) {
            this.activeIdx = nextIdx;
            this.emit(true);
          }
        },
        () => {
          outDeck.pause();
          try { outDeck.currentTime = 0; } catch {}
          this.setDeckVolume(fromIdx, 0);
          this.setDeckVolume(nextIdx, this.volume);
          this.activeIdx = nextIdx;
          this.mixing = false;
          this.emit(true);
        }
      );
    }

    startMonitor() {
      this.stopMonitor();
      this.pollId = setInterval(() => {
        if (!this.playing) return;
        const slot = this.activeIdx;
        const { current, duration } = this.getDeckTiming(slot);
        if (duration > 0) {
          this.progress = clamp(current / duration, 0, 1);
          this.emit(false);

          const remaining = duration - current;
          const isShortFallback = duration < 45;
          const lead = isShortFallback
            ? Math.min(5.2, duration * 0.22)
            : (this.tracks[slot]?.fadeLead || 9.8);
          const xfadeMs = isShortFallback
            ? 4400
            : (this.tracks[slot]?.crossfadeMs || 8400);

          if (!this.mixing && current > 2.5 && remaining <= lead) {
            const nextIdx = (slot + 1) % this.tracks.length;
            this.crossfadeTo(nextIdx, xfadeMs);
          }
        }
      }, 150);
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
