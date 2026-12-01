// =====================================================
// NETBOOK - FANTASY LIBRARY AUDIO ENGINE
// Mendukung file audio lokal di assets/audio/ dengan
// fallback sintesis Web Audio API yang hangat & natural.
// =====================================================

(function (global) {
    "use strict";

    const AUDIO_MANIFEST = {
        cover: "assets/audio/cover-theme.mp3",
        reading: "assets/audio/reading-ambient.mp3",
        ambience: "assets/audio/library-ambience.mp3",
        bookOpen: "assets/audio/book-open.mp3",
        pageTurn: "assets/audio/page-turn.mp3"
    };

    const STORAGE_KEYS = {
        musicEnabled: "netbook_music_enabled",
        sfxEnabled: "netbook_sfx_enabled",
        legacySoundEnabled: "flipbook_sound_enabled",
        musicVolume: "netbook_music_volume",
        sfxVolume: "netbook_sfx_volume"
    };

    const state = {
        musicEnabled: true,
        sfxEnabled: true,
        musicVolume: 0.55,
        sfxVolume: 0.7,
        userInteracted: false,
        autoplayPending: false,
        currentScene: "cover", // "cover" | "reading"
        activeMode: null,      // mode musik yang sedang diputar
        ctx: null,
        reverbNode: null,
        musicMasterGain: null,
        sfxMasterGain: null,
        localTracks: {},       // { key: { el, available, fadeTimer, currentGain } }
        synthLoops: {
            cover: null,
            reading: null,
            ambience: null
        },
        activeSfx: {
            pageTurnStop: null,
            bookOpenStop: null
        },
        lastPageTurnAt: 0,
        lastBookOpenAt: 0,
        isDuckedForVideo: false
    };

    const listeners = new Set();

    function notifyUI() {
        const snapshot = getStatusSnapshot();
        listeners.forEach((fn) => {
            try {
                fn(snapshot);
            } catch (err) {
                console.error("Audio UI listener error:", err);
            }
        });
    }

    function savePreferences() {
        try {
            localStorage.setItem(STORAGE_KEYS.musicEnabled, String(state.musicEnabled));
            localStorage.setItem(STORAGE_KEYS.sfxEnabled, String(state.sfxEnabled));
            localStorage.setItem(STORAGE_KEYS.legacySoundEnabled, String(state.musicEnabled || state.sfxEnabled));
            localStorage.setItem(STORAGE_KEYS.musicVolume, String(state.musicVolume));
            localStorage.setItem(STORAGE_KEYS.sfxVolume, String(state.sfxVolume));
        } catch (e) {
            // Abaikan jika storage diblokir
        }
    }

    // =====================================================
    // INISIALISASI WEB AUDIO CONTEXT & REVERB RUANGAN KUNO
    // =====================================================

    function ensureAudioContext() {
        if (!state.ctx) {
            const AudioCtxClass = global.AudioContext || global.webkitAudioContext;
            if (!AudioCtxClass) return null;

            state.ctx = new AudioCtxClass();

            state.musicMasterGain = state.ctx.createGain();
            state.musicMasterGain.gain.setValueAtTime(
                getEffectiveMusicVolume(),
                state.ctx.currentTime
            );

            // Filter hangat agar nada sintesis terasa seperti ruangan kayu klasik
            const warmthFilter = state.ctx.createBiquadFilter();
            warmthFilter.type = "lowpass";
            warmthFilter.frequency.setValueAtTime(2450, state.ctx.currentTime);
            warmthFilter.Q.setValueAtTime(0.6, state.ctx.currentTime);

            state.reverbNode = createSoftRoomReverb(state.ctx, 1.9);
            const dryGain = state.ctx.createGain();
            const wetGain = state.ctx.createGain();
            dryGain.gain.setValueAtTime(0.76, state.ctx.currentTime);
            wetGain.gain.setValueAtTime(0.32, state.ctx.currentTime);

            warmthFilter.connect(dryGain);
            warmthFilter.connect(state.reverbNode);
            state.reverbNode.connect(wetGain);

            dryGain.connect(state.musicMasterGain);
            wetGain.connect(state.musicMasterGain);
            state.musicMasterGain.connect(state.ctx.destination);

            state.musicWarmthInput = warmthFilter;

            state.sfxMasterGain = state.ctx.createGain();
            state.sfxMasterGain.gain.setValueAtTime(
                state.sfxEnabled ? state.sfxVolume : 0,
                state.ctx.currentTime
            );
            state.sfxMasterGain.connect(state.ctx.destination);
        }

        if (state.ctx && state.ctx.state === "suspended") {
            state.ctx.resume().catch(() => {});
        }
        return state.ctx;
    }

    function createSoftRoomReverb(ctx, durationSec = 1.9) {
        const convolver = ctx.createConvolver();
        const length = Math.floor(ctx.sampleRate * durationSec);
        const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

        for (let ch = 0; ch < 2; ch++) {
            const data = impulse.getChannelData(ch);
            let prev = 0;
            for (let i = 0; i < length; i++) {
                const decay = Math.pow(1 - i / length, 2.7);
                const white = (Math.random() * 2 - 1) * decay;
                // Low-pass smoothing pada tail gema agar lembut
                prev = prev * 0.72 + white * 0.28;
                data[i] = prev * 0.55;
            }
        }
        convolver.buffer = impulse;
        return convolver;
    }

    function getEffectiveMusicVolume() {
        if (!state.musicEnabled) return 0;
        const duckFactor = state.isDuckedForVideo ? 0.22 : 1;
        return state.musicVolume * duckFactor;
    }

    // =====================================================
    // DETEKSI & KONTROL FILE AUDIO LOKAL (assets/audio/)
    // =====================================================

    function preloadLocalTracks() {
        Object.entries(AUDIO_MANIFEST).forEach(([key, src]) => {
            if (state.localTracks[key]) return;
            const audioEl = new Audio();
            audioEl.preload = "auto";
            audioEl.loop = key === "cover" || key === "reading" || key === "ambience";
            audioEl.volume = 0;

            const track = {
                key,
                src,
                el: audioEl,
                available: false,
                checked: false,
                currentGain: 0,
                fadeInterval: null
            };

            audioEl.addEventListener("canplaythrough", () => {
                track.available = true;
                track.checked = true;
                // Jika musik sudah aktif memakai fallback synth saat track lokal selesai dimuat,
                // biarkan transisi mulus pada pergantian scene berikutnya atau tetap sinkron.
            }, { once: true });

            audioEl.addEventListener("error", () => {
                track.available = false;
                track.checked = true;
            }, { once: true });

            audioEl.src = src;
            state.localTracks[key] = track;
        });
    }

    function fadeHtmlTrack(track, targetVol, durationMs, stopWhenZero = false) {
        if (!track || !track.el) return;
        if (track.fadeInterval) {
            clearInterval(track.fadeInterval);
            track.fadeInterval = null;
        }

        const startVol = track.currentGain;
        const clampedTarget = Math.max(0, Math.min(1, targetVol));
        const steps = Math.max(1, Math.round(durationMs / 40));
        let currentStep = 0;

        if (clampedTarget > 0 && track.el.paused) {
            track.el.volume = 0;
            track.el.play().catch(() => {});
        }

        if (Math.abs(clampedTarget - startVol) < 0.005) {
            track.currentGain = clampedTarget;
            track.el.volume = clampedTarget;
            if (stopWhenZero && clampedTarget === 0) {
                track.el.pause();
            }
            return;
        }

        track.fadeInterval = setInterval(() => {
            currentStep += 1;
            const progress = Math.min(1, currentStep / steps);
            // Kurva halus ease-in-out
            const eased = 0.5 - 0.5 * Math.cos(progress * Math.PI);
            const nextVol = startVol + (clampedTarget - startVol) * eased;

            track.currentGain = Math.max(0, Math.min(1, nextVol));
            track.el.volume = track.currentGain;

            if (progress >= 1) {
                clearInterval(track.fadeInterval);
                track.fadeInterval = null;
                if (stopWhenZero && clampedTarget <= 0.001) {
                    track.el.pause();
                }
            }
        }, 40);
    }

    // =====================================================
    // SINTESIS MUSIK FANTASI PERPUSTAKAAN (FALLBACK LOKAL)
    // =====================================================

    // Frekuensi nada (Hz) tangga nada hangat D Dorian / A Minor
    const NOTES = {
        D2: 73.42,
        F2: 87.31,
        G2: 98.00,
        A2: 110.00,
        C3: 130.81,
        D3: 146.83,
        E3: 164.81,
        F3: 174.61,
        G3: 196.00,
        A3: 220.00,
        B3: 246.94,
        C4: 261.63,
        D4: 293.66,
        E4: 329.63,
        F4: 349.23,
        G4: 392.00,
        A4: 440.00,
        B4: 493.88,
        C5: 523.25,
        D5: 587.33,
        E5: 659.25
    };

    function playHarpPianoNote(ctx, destNode, freq, startTime, durationSec, peakGain = 0.12) {
        if (!ctx || !destNode || !freq) return;

        const noteGain = ctx.createGain();
        noteGain.gain.setValueAtTime(0.0001, startTime);
        noteGain.gain.linearRampToValueAtTime(peakGain, startTime + 0.032);
        noteGain.gain.exponentialRampToValueAtTime(peakGain * 0.42, startTime + durationSec * 0.35);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

        // Fundamental lembut (triangle) + overtone hangat (sine 2x)
        const osc1 = ctx.createOscillator();
        osc1.type = "triangle";
        osc1.frequency.setValueAtTime(freq, startTime);

        const osc2 = ctx.createOscillator();
        osc2.type = "sine";
        osc2.frequency.setValueAtTime(freq * 2, startTime);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.setValueAtTime(0.22, startTime);

        osc1.connect(noteGain);
        osc2.connect(overtoneGain);
        overtoneGain.connect(noteGain);
        noteGain.connect(destNode);

        osc1.start(startTime);
        osc2.start(startTime);
        osc1.stop(startTime + durationSec + 0.05);
        osc2.stop(startTime + durationSec + 0.05);
    }

    function playSoftPadChord(ctx, destNode, freqs, startTime, durationSec, peakGain = 0.045) {
        if (!ctx || !destNode) return;

        const chordGain = ctx.createGain();
        chordGain.gain.setValueAtTime(0.0001, startTime);
        chordGain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(1.6, durationSec * 0.3));
        chordGain.gain.setValueAtTime(peakGain, startTime + durationSec * 0.65);
        chordGain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);
        chordGain.connect(destNode);

        freqs.forEach((f, idx) => {
            const osc = ctx.createOscillator();
            osc.type = "sine";
            osc.frequency.setValueAtTime(f, startTime);
            // Sedikit detune alami agar terasa seperti orkestra gesek lembut
            osc.detune.setValueAtTime((idx % 2 === 0 ? -4 : 4), startTime);
            osc.connect(chordGain);
            osc.start(startTime);
            osc.stop(startTime + durationSec + 0.08);
        });
    }

    function createCoverSynthLoop() {
        const ctx = ensureAudioContext();
        if (!ctx || !state.musicWarmthInput) return null;

        const layerGain = ctx.createGain();
        layerGain.gain.setValueAtTime(0.0001, ctx.currentTime);
        layerGain.connect(state.musicWarmthInput);

        // Pola harpa & piano misterius tenang (D Dorian - 8 langkah per frasa)
        const phrases = [
            {
                pad: [NOTES.D3, NOTES.A3, NOTES.F4],
                arp: [NOTES.D4, NOTES.A4, NOTES.F4, NOTES.E4, NOTES.C5, NOTES.A4, NOTES.E4, NOTES.D4]
            },
            {
                pad: [NOTES.C3, NOTES.G3, NOTES.E4],
                arp: [NOTES.C4, NOTES.G4, NOTES.E4, NOTES.D4, NOTES.B4, NOTES.G4, NOTES.E4, NOTES.C4]
            },
            {
                pad: [NOTES.A2, NOTES.E3, NOTES.C4],
                arp: [NOTES.A3, NOTES.E4, NOTES.C4, NOTES.G4, NOTES.A4, NOTES.E4, NOTES.D4, NOTES.E4]
            },
            {
                pad: [NOTES.G2, NOTES.D3, NOTES.B3],
                arp: [NOTES.G3, NOTES.D4, NOTES.B4, NOTES.A4, NOTES.G4, NOTES.D4, NOTES.E4, NOTES.A3]
            }
        ];

        let stepIndex = 0;
        let stopped = false;
        const stepMs = 680;

        function tick() {
            if (stopped || !state.ctx || ctx.state !== "running") return;
            const now = ctx.currentTime + 0.04;
            const phraseIdx = Math.floor(stepIndex / 8) % phrases.length;
            const noteIdx = stepIndex % 8;
            const phrase = phrases[phraseIdx];

            if (noteIdx === 0) {
                playSoftPadChord(ctx, layerGain, phrase.pad, now, 5.4, 0.055);
            }
            const freq = phrase.arp[noteIdx];
            playHarpPianoNote(ctx, layerGain, freq, now, 2.3, noteIdx === 0 ? 0.115 : 0.085);

            stepIndex += 1;
        }

        tick();
        const timerId = setInterval(tick, stepMs);

        return {
            fadeTo(target, durationSec = 1.3, stopAfter = false) {
                const now = ctx.currentTime;
                layerGain.gain.cancelScheduledValues(now);
                layerGain.gain.setValueAtTime(Math.max(0.0001, layerGain.gain.value), now);
                layerGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + durationSec);
                if (stopAfter && target <= 0.001) {
                    setTimeout(() => {
                        this.stop();
                    }, durationSec * 1000 + 80);
                }
            },
            stop() {
                if (stopped) return;
                stopped = true;
                clearInterval(timerId);
                try {
                    layerGain.disconnect();
                } catch (e) {}
            }
        };
    }

    function createReadingSynthLoop() {
        const ctx = ensureAudioContext();
        if (!ctx || !state.musicWarmthInput) return null;

        const layerGain = ctx.createGain();
        layerGain.gain.setValueAtTime(0.0001, ctx.currentTime);
        layerGain.connect(state.musicWarmthInput);

        // Ambient fantasy hangat & sangat nyaman untuk membaca (tempo lebih lapang)
        const sections = [
            {
                pad: [NOTES.A2, NOTES.E3, NOTES.C4, NOTES.G4],
                melody: [NOTES.E4, null, NOTES.A4, NOTES.G4, null, NOTES.E4, NOTES.C4, null]
            },
            {
                pad: [NOTES.F2, NOTES.C3, NOTES.A3, NOTES.E4],
                melody: [NOTES.A4, null, NOTES.E4, NOTES.F4, null, NOTES.C4, NOTES.E4, null]
            },
            {
                pad: [NOTES.C3, NOTES.G3, NOTES.E4, NOTES.B4],
                melody: [NOTES.G4, null, NOTES.E4, NOTES.D4, null, NOTES.C4, NOTES.G3, null]
            },
            {
                pad: [NOTES.G2, NOTES.D3, NOTES.B3, NOTES.D4],
                melody: [NOTES.D4, null, NOTES.B3, NOTES.G4, null, NOTES.E4, NOTES.D4, null]
            }
        ];

        let step = 0;
        let stopped = false;
        const stepMs = 880;

        function tick() {
            if (stopped || !state.ctx || ctx.state !== "running") return;
            const now = ctx.currentTime + 0.05;
            const secIdx = Math.floor(step / 8) % sections.length;
            const pos = step % 8;
            const section = sections[secIdx];

            if (pos === 0) {
                playSoftPadChord(ctx, layerGain, section.pad, now, 7.0, 0.062);
            }

            const note = section.melody[pos];
            if (note) {
                playHarpPianoNote(ctx, layerGain, note, now, 2.8, 0.072);
            }

            step += 1;
        }

        tick();
        const timerId = setInterval(tick, stepMs);

        return {
            fadeTo(target, durationSec = 1.4, stopAfter = false) {
                const now = ctx.currentTime;
                layerGain.gain.cancelScheduledValues(now);
                layerGain.gain.setValueAtTime(Math.max(0.0001, layerGain.gain.value), now);
                layerGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + durationSec);
                if (stopAfter && target <= 0.001) {
                    setTimeout(() => {
                        this.stop();
                    }, durationSec * 1000 + 80);
                }
            },
            stop() {
                if (stopped) return;
                stopped = true;
                clearInterval(timerId);
                try {
                    layerGain.disconnect();
                } catch (e) {}
            }
        };
    }

    function createLibraryAmbienceSynthLoop() {
        const ctx = ensureAudioContext();
        if (!ctx || !state.musicMasterGain) return null;

        const layerGain = ctx.createGain();
        layerGain.gain.setValueAtTime(0.0001, ctx.currentTime);
        layerGain.connect(state.musicMasterGain);

        // Brown noise sangat halus meniru ruangan perpustakaan kuno & desir udara lembut
        const bufferSec = 3;
        const sampleCount = ctx.sampleRate * bufferSec;
        const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < sampleCount; i++) {
            const white = Math.random() * 2 - 1;
            lastOut = (lastOut + 0.02 * white) / 1.02;
            data[i] = lastOut * 2.2;
        }

        const roomSource = ctx.createBufferSource();
        roomSource.buffer = buffer;
        roomSource.loop = true;

        const roomFilter = ctx.createBiquadFilter();
        roomFilter.type = "lowpass";
        roomFilter.frequency.setValueAtTime(340, ctx.currentTime);

        const roomGain = ctx.createGain();
        roomGain.gain.setValueAtTime(0.11, ctx.currentTime);

        roomSource.connect(roomFilter);
        roomFilter.connect(roomGain);
        roomGain.connect(layerGain);
        roomSource.start();

        // Derik api perapian perpustakaan yang sangat pelan dan acak
        let stopped = false;
        const crackleTimer = setInterval(() => {
            if (stopped || !state.ctx || ctx.state !== "running" || Math.random() > 0.42) return;
            try {
                const now = ctx.currentTime;
                const dur = 0.035;
                const cBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
                const cData = cBuf.getChannelData(0);
                for (let i = 0; i < cData.length; i++) {
                    cData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.008));
                }
                const cSrc = ctx.createBufferSource();
                cSrc.buffer = cBuf;

                const bp = ctx.createBiquadFilter();
                bp.type = "bandpass";
                bp.frequency.setValueAtTime(1400 + Math.random() * 1400, now);
                bp.Q.setValueAtTime(3.0, now);

                const cg = ctx.createGain();
                cg.gain.setValueAtTime(0.015 + Math.random() * 0.015, now);

                cSrc.connect(bp);
                bp.connect(cg);
                cg.connect(layerGain);
                cSrc.start(now);
            } catch (e) {}
        }, 720);

        return {
            fadeTo(target, durationSec = 1.5, stopAfter = false) {
                const now = ctx.currentTime;
                layerGain.gain.cancelScheduledValues(now);
                layerGain.gain.setValueAtTime(Math.max(0.0001, layerGain.gain.value), now);
                layerGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + durationSec);
                if (stopAfter && target <= 0.001) {
                    setTimeout(() => {
                        this.stop();
                    }, durationSec * 1000 + 80);
                }
            },
            stop() {
                if (stopped) return;
                stopped = true;
                clearInterval(crackleTimer);
                try {
                    roomSource.stop();
                } catch (e) {}
                try {
                    layerGain.disconnect();
                } catch (e) {}
            }
        };
    }

    // =====================================================
    // TRANSISI SCENE MUSIK (COVER <-> DALAM BUKU)
    // =====================================================

    function applySceneMusic(sceneName, fadeSec = 1.35) {
        state.currentScene = sceneName;

        if (!state.userInteracted || !state.musicEnabled) {
            stopAllMusicLayers(0.4);
            notifyUI();
            return;
        }

        // Jika sudah memutar scene yang sama, jangan restart musik dari awal!
        if (state.activeMode === sceneName) {
            updateLiveVolumes();
            notifyUI();
            return;
        }

        ensureAudioContext();
        const masterTarget = getEffectiveMusicVolume();

        if (sceneName === "cover") {
            stopLayer("reading", fadeSec);
            stopLayer("ambience", fadeSec);
            startOrFadeLayer("cover", 1.0, masterTarget, fadeSec);
        } else {
            stopLayer("cover", fadeSec);
            startOrFadeLayer("reading", 0.92, masterTarget, fadeSec);
            startOrFadeLayer("ambience", 0.38, masterTarget, fadeSec + 0.25);
        }

        state.activeMode = sceneName;
        notifyUI();
    }

    function startOrFadeLayer(key, layerWeight, masterTarget, fadeSec) {
        const localTrack = state.localTracks[key];
        const target = Math.max(0, Math.min(1, masterTarget * layerWeight));

        if (localTrack && localTrack.available) {
            if (state.synthLoops[key]) {
                state.synthLoops[key].fadeTo(0, fadeSec, true);
                state.synthLoops[key] = null;
            }
            fadeHtmlTrack(localTrack, target, fadeSec * 1000, false);
            return;
        }

        // Gunakan sintesis perpustakaan kuno
        if (!state.synthLoops[key]) {
            if (key === "cover") state.synthLoops.cover = createCoverSynthLoop();
            if (key === "reading") state.synthLoops.reading = createReadingSynthLoop();
            if (key === "ambience") state.synthLoops.ambience = createLibraryAmbienceSynthLoop();
        }
        if (state.synthLoops[key]) {
            state.synthLoops[key].fadeTo(layerWeight, fadeSec, false);
        }
    }

    function stopLayer(key, fadeSec) {
        const localTrack = state.localTracks[key];
        if (localTrack && localTrack.currentGain > 0) {
            fadeHtmlTrack(localTrack, 0, fadeSec * 1000, true);
        }
        if (state.synthLoops[key]) {
            const loopRef = state.synthLoops[key];
            state.synthLoops[key] = null;
            loopRef.fadeTo(0, fadeSec, true);
        }
    }

    function stopAllMusicLayers(fadeSec = 0.45) {
        stopLayer("cover", fadeSec);
        stopLayer("reading", fadeSec);
        stopLayer("ambience", fadeSec);
        state.activeMode = null;
    }

    function updateLiveVolumes() {
        const effectiveMusic = getEffectiveMusicVolume();

        if (state.ctx && state.musicMasterGain) {
            const now = state.ctx.currentTime;
            state.musicMasterGain.gain.cancelScheduledValues(now);
            state.musicMasterGain.gain.setTargetAtTime(effectiveMusic, now, 0.06);
        }

        if (state.ctx && state.sfxMasterGain) {
            const now = state.ctx.currentTime;
            state.sfxMasterGain.gain.cancelScheduledValues(now);
            state.sfxMasterGain.gain.setTargetAtTime(
                state.sfxEnabled ? state.sfxVolume : 0,
                now,
                0.04
            );
        }

        // Update volume file lokal yang sedang aktif
        const weights = { cover: 1.0, reading: 0.92, ambience: 0.38 };
        Object.entries(weights).forEach(([key, weight]) => {
            const track = state.localTracks[key];
            if (!track || !track.available || !track.el || track.el.paused) return;
            const shouldPlay =
                state.musicEnabled &&
                state.userInteracted &&
                ((state.currentScene === "cover" && key === "cover") ||
                    (state.currentScene === "reading" && (key === "reading" || key === "ambience")));
            if (shouldPlay) {
                fadeHtmlTrack(track, effectiveMusic * weight, 160, false);
            }
        });
    }

    // =====================================================
    // EFEK SUARA (SFX) ANTI-TUMPUK
    // =====================================================

    function playPageTurnSound() {
        if (!state.sfxEnabled) return;
        const nowMs = Date.now();
        if (nowMs - state.lastPageTurnAt < 75) return;
        state.lastPageTurnAt = nowMs;

        state.userInteracted = true;

        // Hentikan efek balik halaman sebelumnya agar tidak bertumpuk
        if (typeof state.activeSfx.pageTurnStop === "function") {
            state.activeSfx.pageTurnStop();
            state.activeSfx.pageTurnStop = null;
        }

        const localTrack = state.localTracks.pageTurn;
        if (localTrack && localTrack.available && localTrack.el) {
            try {
                const el = localTrack.el;
                el.pause();
                el.currentTime = 0;
                el.volume = Math.max(0, Math.min(1, state.sfxVolume * 0.72));
                el.play().catch(() => {});
                state.activeSfx.pageTurnStop = () => {
                    el.pause();
                    el.currentTime = 0;
                };
                return;
            } catch (e) {}
        }

        try {
            const ctx = ensureAudioContext();
            if (!ctx || !state.sfxMasterGain) return;

            const duration = 0.24;
            const sampleRate = ctx.sampleRate;
            const bufferSize = Math.floor(sampleRate * duration);
            const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
            const data = buffer.getChannelData(0);

            for (let i = 0; i < bufferSize; i++) {
                const t = i / sampleRate;
                const env = Math.sin(Math.min(1, t / 0.045) * (Math.PI / 2)) * Math.exp(-t / 0.075);
                data[i] = (Math.random() * 2 - 1) * env;
            }

            const noise = ctx.createBufferSource();
            noise.buffer = buffer;

            const filter = ctx.createBiquadFilter();
            filter.type = "bandpass";
            filter.frequency.setValueAtTime(1450, ctx.currentTime);
            filter.frequency.exponentialRampToValueAtTime(640, ctx.currentTime + duration);
            filter.Q.setValueAtTime(1.8, ctx.currentTime);

            const sfxGain = ctx.createGain();
            sfxGain.gain.setValueAtTime(0.001, ctx.currentTime);
            sfxGain.gain.linearRampToValueAtTime(0.36, ctx.currentTime + 0.025);
            sfxGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

            noise.connect(filter);
            filter.connect(sfxGain);
            sfxGain.connect(state.sfxMasterGain);
            noise.start();

            state.activeSfx.pageTurnStop = () => {
                try {
                    sfxGain.gain.cancelScheduledValues(ctx.currentTime);
                    sfxGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.015);
                    noise.stop(ctx.currentTime + 0.04);
                } catch (e) {}
            };
        } catch (e) {}
    }

    function playBookOpenSound() {
        if (!state.sfxEnabled) return;
        const nowMs = Date.now();
        if (nowMs - state.lastBookOpenAt < 250) return;
        state.lastBookOpenAt = nowMs;

        state.userInteracted = true;

        if (typeof state.activeSfx.bookOpenStop === "function") {
            state.activeSfx.bookOpenStop();
            state.activeSfx.bookOpenStop = null;
        }

        const localTrack = state.localTracks.bookOpen;
        if (localTrack && localTrack.available && localTrack.el) {
            try {
                const el = localTrack.el;
                el.pause();
                el.currentTime = 0;
                // Hindari suara terlalu keras
                el.volume = Math.max(0, Math.min(1, state.sfxVolume * 0.52));
                el.play().catch(() => {});
                state.activeSfx.bookOpenStop = () => {
                    el.pause();
                    el.currentTime = 0;
                };
                return;
            } catch (e) {}
        }

        try {
            const ctx = ensureAudioContext();
            if (!ctx || !state.sfxMasterGain) return;

            const now = ctx.currentTime;

            // 1. Geseran lembut sampul kulit tebal
            const leatherOsc = ctx.createOscillator();
            leatherOsc.type = "sine";
            leatherOsc.frequency.setValueAtTime(108, now);
            leatherOsc.frequency.exponentialRampToValueAtTime(48, now + 0.14);

            const leatherGain = ctx.createGain();
            leatherGain.gain.setValueAtTime(0.001, now);
            leatherGain.gain.linearRampToValueAtTime(0.14, now + 0.018);
            leatherGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

            leatherOsc.connect(leatherGain);
            leatherGain.connect(state.sfxMasterGain);
            leatherOsc.start(now);
            leatherOsc.stop(now + 0.18);

            // 2. Desiran halus lembaran kertas kuno terbuka
            const duration = 0.42;
            const bufferSize = Math.floor(ctx.sampleRate * duration);
            const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) {
                const t = i / ctx.sampleRate;
                const swell = Math.sin(Math.PI * Math.min(1, t / duration));
                data[i] = (Math.random() * 2 - 1) * swell;
            }

            const swoosh = ctx.createBufferSource();
            swoosh.buffer = buffer;

            const filter = ctx.createBiquadFilter();
            filter.type = "bandpass";
            filter.frequency.setValueAtTime(620, now + 0.04);
            filter.frequency.linearRampToValueAtTime(1150, now + 0.2);
            filter.frequency.exponentialRampToValueAtTime(460, now + duration);
            filter.Q.setValueAtTime(1.4, now);

            const swooshGain = ctx.createGain();
            swooshGain.gain.setValueAtTime(0.001, now);
            swooshGain.gain.linearRampToValueAtTime(0.22, now + 0.12);
            swooshGain.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.04);

            swoosh.connect(filter);
            filter.connect(swooshGain);
            swooshGain.connect(state.sfxMasterGain);
            swoosh.start(now + 0.04);

            state.activeSfx.bookOpenStop = () => {
                try {
                    swoosh.stop();
                    leatherOsc.stop();
                } catch (e) {}
            };
        } catch (e) {}
    }

    // =====================================================
    // API PUBLIK & KONTROL STATUS
    // =====================================================

    function registerFirstInteraction(currentScene) {
        if (currentScene) state.currentScene = currentScene;
        if (state.autoplayPending) {
            state.autoplayPending = false;
            state.activeMode = null;
            if (state.musicEnabled) {
                applySceneMusic(state.currentScene, 1.5);
            } else {
                notifyUI();
            }
            return;
        }
        if (state.userInteracted) {
            ensureAudioContext();
            return;
        }
        state.userInteracted = true;
        if (state.musicEnabled) {
            applySceneMusic(state.currentScene, 1.5);
        } else {
            notifyUI();
        }
    }

    function attemptAutoplay(currentScene) {
        if (state.userInteracted || state.autoplayPending) return;
        if (currentScene) state.currentScene = currentScene;
        state.userInteracted = true;
        state.autoplayPending = true;
        if (state.musicEnabled) {
            applySceneMusic(state.currentScene, 1.5);
        }
    }

    function setScene(sceneName, options = {}) {
        const nextScene = sceneName === "reading" ? "reading" : "cover";
        const fadeSec = typeof options.fadeSec === "number" ? options.fadeSec : 1.35;
        state.currentScene = nextScene;

        if (!state.userInteracted) {
            notifyUI();
            return;
        }
        applySceneMusic(nextScene, fadeSec);
    }

    function setMusicEnabled(enabled) {
        state.musicEnabled = Boolean(enabled);
        state.userInteracted = true;
        savePreferences();

        if (state.musicEnabled) {
            applySceneMusic(state.currentScene, 1.0);
        } else {
            stopAllMusicLayers(0.6);
            notifyUI();
        }
        return state.musicEnabled;
    }

    function toggleMusic() {
        return setMusicEnabled(!state.musicEnabled);
    }

    function setSfxEnabled(enabled) {
        state.sfxEnabled = Boolean(enabled);
        state.userInteracted = true;
        savePreferences();
        updateLiveVolumes();
        notifyUI();
        return state.sfxEnabled;
    }

    function setMusicVolume(vol) {
        state.musicVolume = Math.max(0, Math.min(1, Number(vol) || 0));
        state.userInteracted = true;
        savePreferences();
        updateLiveVolumes();
        notifyUI();
    }

    function setSfxVolume(vol) {
        state.sfxVolume = Math.max(0, Math.min(1, Number(vol) || 0));
        state.userInteracted = true;
        savePreferences();
        updateLiveVolumes();
        notifyUI();
    }

    function getStatusSnapshot() {
        let statusLabel = "Menunggu interaksi";
        if (!state.musicEnabled && !state.sfxEnabled) {
            statusLabel = "Audio nonaktif";
        } else if (!state.musicEnabled && state.sfxEnabled) {
            statusLabel = "Musik mati • Efek suara aktif";
        } else if (!state.userInteracted || state.autoplayPending) {
            statusLabel = "Siap aktif saat disentuh";
        } else if (state.currentScene === "cover") {
            statusLabel = "Musik Sampul Perpustakaan";
        } else {
            statusLabel = "Ambient Membaca & Perpustakaan";
        }

        const hasLocalMusic = Boolean(
            (state.localTracks.cover && state.localTracks.cover.available) ||
            (state.localTracks.reading && state.localTracks.reading.available)
        );

        return {
            musicEnabled: state.musicEnabled,
            sfxEnabled: state.sfxEnabled,
            musicVolume: state.musicVolume,
            sfxVolume: state.sfxVolume,
            userInteracted: state.userInteracted && !state.autoplayPending,
            currentScene: state.currentScene,
            statusLabel,
            audioSourceLabel: hasLocalMusic ? "Audio Lokal (assets/audio)" : "Sintesis Perpustakaan Kuno"
        };
    }

    function onStatusChange(fn) {
        if (typeof fn === "function") {
            listeners.add(fn);
            fn(getStatusSnapshot());
        }
        return () => listeners.delete(fn);
    }

    // Redupkan musik sementara saat video pembelajaran di halaman custom diputar
    document.addEventListener("play", (e) => {
        if (e.target && e.target.tagName === "VIDEO") {
            state.isDuckedForVideo = true;
            updateLiveVolumes();
        }
    }, true);

    document.addEventListener("pause", (e) => {
        if (e.target && e.target.tagName === "VIDEO") {
            state.isDuckedForVideo = false;
            updateLiveVolumes();
        }
    }, true);

    document.addEventListener("ended", (e) => {
        if (e.target && e.target.tagName === "VIDEO") {
            state.isDuckedForVideo = false;
            updateLiveVolumes();
        }
    }, true);

    // Pause halus jika tab disembunyikan, lanjutkan saat kembali
    document.addEventListener("visibilitychange", () => {
        if (!state.ctx) return;
        if (document.hidden) {
            if (state.ctx.state === "running") {
                state.ctx.suspend().catch(() => {});
            }
            Object.values(state.localTracks).forEach((t) => {
                if (t.el && !t.el.paused && (t.key === "cover" || t.key === "reading" || t.key === "ambience")) {
                    t.el.pause();
                }
            });
        } else if (state.userInteracted && state.musicEnabled) {
            state.ctx.resume().catch(() => {});
            Object.values(state.localTracks).forEach((t) => {
                const active =
                    t.available &&
                    ((state.currentScene === "cover" && t.key === "cover") ||
                        (state.currentScene === "reading" && (t.key === "reading" || t.key === "ambience")));
                if (active && t.el.paused) {
                    t.el.play().catch(() => {});
                }
            });
        }
    });

    preloadLocalTracks();

    global.NetbookAudio = {
        AUDIO_MANIFEST,
        attemptAutoplay,
        registerFirstInteraction,
        setScene,
        playPageTurnSound,
        playBookOpenSound,
        setMusicEnabled,
        toggleMusic,
        setSfxEnabled,
        setMusicVolume,
        setSfxVolume,
        getStatusSnapshot,
        onStatusChange
    };
})(window);
