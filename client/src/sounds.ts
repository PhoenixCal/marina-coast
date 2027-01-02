// Marina Coast sound effects.
//
// The sounds Selena chose are real recordings, bundled with the game:
//   - clock-tick-tack.mp3  — the apartment clock (tick-tack, no chimes)
//   - doorbell-7.mp3       — the front-door doorbell
//   - sliding-door-4.mp3   — trying to open your door with your key
//   - sliding-door-5.mp3   — the sliding glass balcony door
//   - heels-1.mp3          — walking in heels
//   - sneakers-8.mp3       — walking in sneakers (on linoleum)
//   - sandals-4.mp3        — walking in sandals
//   - princess-voice-5.mp3 — the talking mirror's elegant princess voice
//   - bubbles-10.mp3       — peaceful hot-tub bubbles
//   - shower-1.mp3         — the waterfall shower
//   - toilet-8.mp3         — toilet flush and fill
//   - cart-2.mp3           — shopping cart rolling on the store floor
//   - car-7.mp3            — inside-the-car driving (Nissan Altima pedal)
//   - cuddly-that-happy-song.mp3        — "That Happy Song" (Joystock),
//     Selena's whistling Ballad 2, full track
//   - cuddly-monkeys-spinning-monkeys.mp3 — "Monkeys Spinning Monkeys"
//     (Kevin MacLeod), her Ballad 13, full track
//   - cuddly-merry-go.mp3               — "Merry Go" (Kevin MacLeod),
//     her Ballad 16, full track
//   - cuddly-carefree.mp3               — "Carefree" (Kevin MacLeod),
//     her Ballad 18, full track
//   - cuddly-wholesome.mp3              — "Wholesome" (Kevin MacLeod),
//     her Ballad 25, full track
//   - brightly-fancy.mp3                — "Brightly Fancy"
//     (Kevin MacLeod), her Ballad 31, full track — she picked this
//     one for EVERYWHERE, so the one shared file is in BOTH
//     rotations below.
//     Those six rotate inside the pet shop only (see the the pet shop
//     music section below); credits are shown in the shop in the App.
//   - background-cheery-monday.mp3      — "Cheery Monday"
//     (Kevin MacLeod), her Ballad 21, full track
//   - background-george-street-shuffle.mp3 — "George Street Shuffle"
//     (Kevin MacLeod), her Ballad 23, the jazz one, full track
//     Those two, plus "Brightly Fancy", rotate as the general Grand
//     Aurora background music everywhere OUTSIDE the pet shop (see the
//     background music section below); credits are shown in Settings
//     in the App. Ballads 22 and 24 were not picked and are NOT here.
//   - cafe-gymnopedie-no-1.mp3          — "Gymnopedie No. 1"
//     (Kevin MacLeod), her Café 1 pick, full solo-piano track
//   - cafe-cool-vibes.mp3               — "Cool Vibes"
//     (Kevin MacLeod), her Café 6 pick, slow jazz trio
//   - cafe-vibing-over-venus.mp3        — "Vibing Over Venus"
//     (Kevin MacLeod), her Café 8 pick, jazzy café lounge
//     Those three rotate inside the café only (see the café music
//     section below); credits are shown in the café and in
//     Settings. Café 2-5 and 7 were not picked and are NOT here.
//
// SOUND FIRST, THEN SPEECH. Selena plays with iOS VoiceOver, and a sound
// playing at the same moment as a screen-reader announcement makes
// VoiceOver glitch or swallow the speech. So every effect here returns
// a Promise that resolves only when the sound has ENDED (or been
// trimmed/stopped). Callers must await that promise, wait a short beat,
// and only THEN update the aria-live announcement — the live region
// never changes while audio is playing.
//
// Volumes are LOUD ENOUGH TO HEAR: an earlier build ran everything at
// ~20% and Selena could not hear the clock, the weather, or any effect
// at all. Defaults now sit at clearly audible levels (master ~90%),
// and the player can still turn them down with the Sound volume slider.
//
// iOS LOUDNESS (the "quieter button does nothing" bug): iOS Safari
// IGNORES HTMLAudioElement.volume — on an iPhone an audio element's
// volume is read-only and follows the hardware buttons. Every earlier
// build set loudness through .volume, so on Selena's iPhone the
// percent changed on screen while the actual loudness never moved.
// All persistent elements are therefore routed through WebAudio
// GainNodes (see wireGain below) and loudness is set with gain.gain,
// which iOS DOES honor. Element .volume is only a desktop fallback.
//
// iOS UNLOCK: Safari only lets an audio element start if it has been
// played from a user gesture at least once. All effects therefore play
// through ONE persistent <audio> element that unlockAudio() primes
// (plays a silent clip) inside the first tap/keypress handler; after
// that, swapping its src and calling play() works even from async
// callbacks. The clock, weather, and fireplace loops have their own persistent
// elements, likewise resumed on the first gesture.
//
// The background clock loop loops under everything while inside, and
// it DUCKS (drops to a whisper) whenever an announcement fires, so it
// never suppresses speech either.

import clockUrl from "./assets/sounds/clock-tick-tack.mp3";
import doorbellUrl from "./assets/sounds/doorbell-7.mp3";
import keyDoorUrl from "./assets/sounds/sliding-door-4.mp3";
import balconyDoorUrl from "./assets/sounds/sliding-door-5.mp3";
import heelsUrl from "./assets/sounds/heels-1.mp3";
import sneakersUrl from "./assets/sounds/sneakers-8.mp3";
import sandalsUrl from "./assets/sounds/sandals-4.mp3";
import hotTubUrl from "./assets/sounds/bubbles-10.mp3";
import showerUrl from "./assets/sounds/shower-1.mp3";
import toiletUrl from "./assets/sounds/toilet-8.mp3";
import cartUrl from "./assets/sounds/cart-2.mp3";
import carUrl from "./assets/sounds/car-7.mp3";
import princessVoiceUrl from "./assets/sounds/princess-voice-5.mp3";
// Kids running (Selena, 2027-01-01): real recording, Freesound CC0,
// "Footsteps Running Away Fading 2" by Rudmer_Rotteveel (316922),
// trimmed and loudness-normalized. Not synthesized.
import kidRunningUrl from "./assets/sounds/kid-running.mp3";

let enabled = true;

// Master volume for effects, 0..1. Default is HIGH (0.9): an earlier
// build defaulted to 0.4 and, stacked with the effect fraction below,
// Selena could not hear ANY sound on her iPhone. The player can change
// this with the Sound volume slider (which also defaults high now).
let masterVolume = 0.9;

// Effects play at this fraction of the master volume. Kept close to 1
// so chosen recordings are clearly audible at the default volume.
const EFFECT_LEVEL = 0.9;
const effectVolume = () => masterVolume * EFFECT_LEVEL;

// --- Call ducking (v37) -----------------------------------------------------
// While the player is on a phone call or in voice chat (microphone
// on), the background — music (town, pet shop, and café), beach
// waves, and the apartment clock — ducks down to a whisper so real
// voices are never covered. It is NOT the announcement ducking
// Selena asked to remove from music: this only happens during calls
// and voice chat, and everything comes back to its exact chosen
// level the moment the call ends or the mic turns off.
let callDucking = false;
const CALL_DUCK_FACTOR = 0.12;
// Dictation quiet (Selena, 2026-12-28): while a chat/text box is
// focused and she is dictating, ALL game background sound turns
// off completely so dictation and VoiceOver own her ears; it comes
// back at its exact chosen level the moment she leaves the box.
let dictationQuiet = false;
const callDuckFactor = () => (dictationQuiet ? 0 : callDucking ? CALL_DUCK_FACTOR : 1);

/** Turn dictation quiet on/off (phone.tsx drives this from chat
 *  and text box focus). Reapplies every background channel. */
export function setDictationQuiet(on: boolean) {
  if (dictationQuiet === on) return;
  dictationQuiet = on;
  applyClockVolume();
  applyWavesVolume();
  applyFireplaceVolume();
  applyCuddlyVolume();
  applyCafeVolume();
  applyGeneralBackgroundVolume();
}

/** Turn call ducking on/off (phone.tsx drives this from call + mic
 *  state). Reapplies every background channel at once. */
export function setCallDucking(on: boolean) {
  if (callDucking === on) return;
  callDucking = on;
  applyClockVolume();
  applyWavesVolume();
  applyCuddlyVolume();
  applyCafeVolume();
  applyGeneralBackgroundVolume();
}

export function isCallDucking() {
  return callDucking;
}

// --- WebAudio gain routing (loudness that works on iPhone) -----------------
//
// Each persistent <audio> element (effects, clock, waves, fireplace, walking) is
// wired ONCE through a GainNode: element -> MediaElementSource ->
// GainNode -> destination. Loudness is then controlled exclusively
// through that gain (the element's own volume is pinned to 1 once
// wired, so there is exactly one control and it works on iOS).
// wireGain is lazy and retrying: if the AudioContext cannot be made
// yet, setElementLevel falls back to element.volume (honored by
// desktop browsers) and wiring is retried on the next level change.

let audioCtx: AudioContext | null = null;

function ensureAudioContext(): AudioContext | null {
  try {
    if (!audioCtx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === "suspended") void audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

const gainByElement = new WeakMap<HTMLAudioElement, GainNode>();

function wireGain(el: HTMLAudioElement, level: number): GainNode | null {
  const existing = gainByElement.get(el);
  if (existing) return existing;
  const ac = ensureAudioContext();
  if (!ac) return null;
  try {
    const source = ac.createMediaElementSource(el);
    const gain = ac.createGain();
    gain.gain.value = Math.max(0, Math.min(1, level));
    source.connect(gain);
    gain.connect(ac.destination);
    gainByElement.set(el, gain);
    try {
      el.volume = 1;
    } catch {
      // ignore
    }
    return gain;
  } catch {
    // Already wired elsewhere or routing unsupported — caller falls
    // back to element.volume.
    return null;
  }
}

/** Set an element's REAL loudness (0..1): through its GainNode when
 *  wired (works on iPhone), else through element.volume (desktop).
 *  The applied level is also mirrored to the element's data-fs-gain
 *  attribute so the loudness actually in force can be checked. */
function setElementLevel(el: HTMLAudioElement, level: number) {
  const clamped = Math.max(0, Math.min(1, level));
  try {
    el.dataset.fsGain = clamped.toFixed(2);
  } catch {
    // ignore
  }
  const gain = wireGain(el, clamped);
  if (gain) {
    try {
      gain.gain.value = clamped;
    } catch {
      // ignore
    }
    try {
      el.volume = 1;
    } catch {
      // ignore
    }
  } else {
    try {
      el.volume = clamped;
    } catch {
      // ignore
    }
  }
}

/** The loudness actually applied to an element right now. */
function elementLevel(el: HTMLAudioElement | null, fallback: number): number {
  if (!el) return fallback;
  const gain = gainByElement.get(el);
  if (gain) return gain.gain.value;
  try {
    return el.volume;
  } catch {
    return fallback;
  }
}

export function setSoundEnabled(on: boolean) {
  enabled = on;
  if (!on) {
    stopAllRecordings();
    stopWalkLoop();
    pauseClockLoop();
    pauseWavesLoop();
    pauseFireplaceLoop();
    pauseCuddlyMusic();
    pauseCafeMusic();
    pauseGeneralBackgroundMusic();
  } else {
    resumeClockLoop();
    resumeWavesLoop();
    resumeFireplaceLoop();
    resumeCuddlyMusic();
    resumeCafeMusic();
    resumeGeneralBackgroundMusic();
  }
}

/** Master effect volume, 0..1, from the Sound volume slider in the UI. */
export function setSoundVolume(v: number) {
  masterVolume = Math.max(0, Math.min(1, v));
  if (effectAudio) setElementLevel(effectAudio, effectVolume());
  applyClockVolume();
  applyWavesVolume();
  applyFireplaceVolume();
  applyWalkVolume();
  applyCuddlyVolume();
  applyCafeVolume();
  applyGeneralBackgroundVolume();
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Beat of silence callers wait AFTER a sound ends, before announcing,
 *  so iOS VoiceOver has a clean moment to start speaking. */
export const ANNOUNCE_GAP_MS = 450;

// --- Real recordings -------------------------------------------------------
//
// ALL effects play through ONE persistent <audio id="frost-effect-player">
// element in the DOM. iOS Safari refuses to start an audio element that
// has never been played from a user gesture, and most game sounds are
// triggered from async callbacks (after a server round-trip), long
// after the tap. unlockAudio() primes this element with a silent clip
// inside the first tap handler; from then on, changing its src and
// calling play() works anywhere. Only ONE effect plays at a time:
// starting a new one settles (stops) the previous one first, so sounds
// never overlap each other or speech.

let effectAudio: HTMLAudioElement | null = null;
let audioUnlocked = false;
/** Settles the currently playing effect's promise, if any. */
let settleCurrentEffect: (() => void) | null = null;

function ensureEffectAudio(): HTMLAudioElement | null {
  try {
    if (!effectAudio) {
      effectAudio = document.createElement("audio");
      effectAudio.id = "frost-effect-player";
      effectAudio.preload = "auto";
      effectAudio.setAttribute("aria-hidden", "true");
      effectAudio.style.display = "none";
      document.body.appendChild(effectAudio);
      setElementLevel(effectAudio, effectVolume());
    }
    return effectAudio;
  } catch {
    return null;
  }
}

function stopAllRecordings() {
  if (settleCurrentEffect) settleCurrentEffect();
  if (effectAudio) {
    try {
      effectAudio.pause();
    } catch {
      // ignore
    }
  }
}

/**
 * Plays one recording on the shared effect element and resolves when
 * it has finished — either by reaching its natural end or by being
 * trimmed at `maxMs` (used to keep movement sounds to ~1–2 seconds).
 * Callers that must hear the WHOLE clip (the talking mirror's voice,
 * the doorbell) pass no maxMs: nothing cuts them off. Never rejects.
 */
function playRecording(url: string, maxMs?: number, level?: number): Promise<void> {
  if (!enabled) return Promise.resolve();
  const el = ensureEffectAudio();
  if (!el) return Promise.resolve();
  stopAllRecordings();
  return new Promise<void>((resolve) => {
    let settled = false;
    let trimTimer: number | undefined;
    const done = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(trimTimer);
      el.removeEventListener("ended", done);
      el.removeEventListener("error", done);
      try {
        el.pause();
      } catch {
        // ignore
      }
      if (settleCurrentEffect === done) settleCurrentEffect = null;
      // If the phone paused a background loop while this effect
      // played, pick it back up from exactly where it left off.
      resumeWavesLoop();
      resumeFireplaceLoop();
      resumeCuddlyMusic();
      resumeCafeMusic();
      resumeGeneralBackgroundMusic();
      resolve();
    };
    settleCurrentEffect = done;
    el.addEventListener("ended", done);
    el.addEventListener("error", done);
    if (maxMs) trimTimer = window.setTimeout(done, maxMs);
    try {
      el.src = url;
      setElementLevel(el, level ?? effectVolume());
      el.currentTime = 0;
      void el
        .play()
        .then(() => {
          audioUnlocked = true;
        })
        .catch(() => done());
    } catch {
      // Audio unavailable — narration text still carries the moment.
      done();
    }
  });
}

function walkUrl(shoeSound: string): string {
  if (shoeSound === "heels") return heelsUrl;
  if (shoeSound === "sandals") return sandalsUrl;
  return sneakersUrl;
}

/** Walking in the shoes currently worn — the FULL recording, played
 *  altogether from start to finish, never chopped into pieces.
 *  Selena asked for this specifically: the walking was cut up into
 *  1.4-second fragments and sounded fake. One press of Walk now plays
 *  the whole continuous footsteps recording (about 6–8 seconds of
 *  real walking), and the announcement waits until it has ended. */
export function playWalk(shoeSound: string, _steps = 1): Promise<void> {
  void _steps;
  return playRecording(walkUrl(shoeSound));
}

export const playStep = playWalk;

/** A short step sound for tiny indoor moves (opening the wardrobe,
 *  stepping back into the living room) where a full 8-second walk
 *  would be silly. Journeys outside use playWalk / the walk loop. */
export function playShortStep(shoeSound: string): Promise<void> {
  return playRecording(walkUrl(shoeSound), 1400);
}

// --- Continuous walking loop (Auto Walk journeys) ---------------------------
//
// During an Auto Walk the footsteps flow CONTINUOUSLY on their own
// looping element — one unbroken stream of walking for the whole
// journey, instead of a chopped clip restarted at every block. The
// loop DUCKS to a whisper while an announcement speaks (same trick as
// the clock), so VoiceOver is never covered, and it stops the moment
// the walk arrives; the arrival announcement comes after it stops.

let walkAudio: HTMLAudioElement | null = null;
let walkDucked = false;
let walkDuckTimer: number | undefined;

function applyWalkVolume() {
  if (!walkAudio) return;
  setElementLevel(walkAudio, effectVolume() * (walkDucked ? 0.18 : 0.95));
}

export function startWalkLoop(shoeSound: string) {
  if (!enabled) return;
  try {
    if (!walkAudio) {
      walkAudio = document.createElement("audio");
      walkAudio.id = "frost-walk-loop";
      walkAudio.loop = true;
      walkAudio.preload = "auto";
      walkAudio.setAttribute("aria-hidden", "true");
      walkAudio.style.display = "none";
      document.body.appendChild(walkAudio);
    }
    const url = walkUrl(shoeSound);
    if (!walkAudio.src.endsWith(url)) walkAudio.src = url;
    walkDucked = false;
    applyWalkVolume();
    if (walkAudio.paused) {
      walkAudio.currentTime = 0;
      void walkAudio.play().then(() => { audioUnlocked = true; }).catch(() => {});
    }
  } catch {
    // ignore — narration still carries the journey
  }
}

/** Duck the walking loop under an announcement for a few seconds. */
export function duckWalkLoop(ms = 2800) {
  if (!walkAudio || walkAudio.paused) return;
  walkDucked = true;
  applyWalkVolume();
  window.clearTimeout(walkDuckTimer);
  walkDuckTimer = window.setTimeout(() => {
    walkDucked = false;
    applyWalkVolume();
  }, ms);
}

export function stopWalkLoop() {
  window.clearTimeout(walkDuckTimer);
  walkDucked = false;
  if (!walkAudio) return;
  try {
    walkAudio.pause();
    walkAudio.currentTime = 0;
  } catch {
    // ignore
  }
}

/** The shopping cart rolling — trimmed short like a step. */
export function playCartRoll(): Promise<void> {
  return playRecording(cartUrl, 1500);
}

/** The sliding glass balcony door opening and closing. */
export function playSlideDoor(): Promise<void> {
  return playRecording(balconyDoorUrl, 2500);
}

/** Trying to open your front door with your key — the whole clip
 *  (about 3.6 seconds: key turning, door working at the lock). */
export function playKeyDoor(): Promise<void> {
  return playRecording(keyDoorUrl);
}

/** The front-door doorbell — a visitor is here. The full 6-second
 *  wired chime plays; it is never trimmed. */
export function playDoorbell(): Promise<void> {
  return playRecording(doorbellUrl);
}

/** The waterfall shower. */
export function playShower(): Promise<void> {
  return playRecording(showerUrl, 4000);
}

/** The toilet flushing and the tank filling back up. */
export function playToilet(): Promise<void> {
  return playRecording(toiletUrl, 4000);
}

/** Peaceful hot-tub bubbles in the amenities area. */
export function playHotTub(): Promise<void> {
  return playRecording(hotTubUrl, 4000);
}

/** Driving from inside the car — trimmed to a short pull-away. */
export function playCar(): Promise<void> {
  return playRecording(carUrl, 2000);
}

// The talking mirror has NO fixed recorded voice line: a prerecorded
// sentence named specific clothes (a pink skirt) no matter what the
// player had equipped, so the mirror seemed to judge clothes that
// were not being worn. The mirror now chimes, then announces a
// verdict about exactly the equipped outfit.
//
// Mirror loudness: its OWN level (0..1), default 0.9 — decent and
// clearly audible (Selena: the mirror was perfect but she could not
// hear it) — set by the Mirror loudness slider/steppers in Settings,
// separate from every other channel.
let mirrorVolumeLevel = 0.9;

/** The Mirror loudness slider/steppers in the UI (0..1). Mirror only. */
export function setMirrorVolume(v: number) {
  mirrorVolumeLevel = Math.max(0, Math.min(1, v));
}

export function getMirrorVolume() {
  return mirrorVolumeLevel;
}

// --- The apartment clock loop ----------------------------------------------
//
// A real tick-tack recording with NO chimes, looping continuously while
// Selena is inside her apartment (living room, wardrobe, balcony — every
// inside view). It lives on its OWN channel: effect sounds never stop
// it. It runs at its OWN loudness (the Clock loudness slider, default
// 30%) — a clearly audible tick-tack in the background — and it
// DUCKS to a whisper for a few seconds whenever an announcement fires,
// so it never covers VoiceOver speech.
//
// Browsers block audio until the first tap, so the loop element is
// created up front and play() is retried on the first user interaction
// (see unlockAudio / the pointer handler installed by the App) — after
// that first tap it starts reliably and keeps looping.
//
// The loop is a real <audio id="frost-clock-loop"> element in the DOM so
// its state (paused / volume / loop) can be checked.

// Clock loudness: the clock has its OWN level now, set by the Clock
// loudness slider in the UI (0..1) — independent of the master Sound
// volume, so Selena can make the tick-tack softer or louder without
// touching anything else. Default 0.30: the gentle background level
// she asked for after the clock was too loud (it used to be 0.65 of
// master, then 0.30 of master; 0.30 flat is about the same loudness).
// It DUCKS to a whisper of itself under announcements.
let clockVolumeLevel = 0.3;
const CLOCK_DUCK_RATIO = 0.27;
let clockAudio: HTMLAudioElement | null = null;
let clockWanted = false;
let clockEnabledPref = false; // clock removed 2026-12-28
let clockDucked = false;
let duckTimer: number | undefined;

function clockBaseVolume() {
  return clockVolumeLevel * (clockDucked ? CLOCK_DUCK_RATIO : 1) * callDuckFactor();
}

/** The Clock loudness slider in the UI (0..1). Clock only. */
export function setClockVolume(v: number) {
  clockVolumeLevel = Math.max(0, Math.min(1, v));
  applyClockVolume();
}

export function getClockVolume() {
  return clockVolumeLevel;
}

function applyClockVolume() {
  if (!clockAudio) return;
  setElementLevel(clockAudio, clockBaseVolume());
}

function ensureClockAudio(): HTMLAudioElement | null {
  try {
    if (!clockAudio) {
      clockAudio = document.createElement("audio");
      clockAudio.id = "frost-clock-loop";
      clockAudio.src = clockUrl;
      clockAudio.loop = true;
      clockAudio.preload = "auto";
      clockAudio.setAttribute("aria-hidden", "true");
      clockAudio.style.display = "none";
      document.body.appendChild(clockAudio);
    }
    applyClockVolume();
    return clockAudio;
  } catch {
    return null;
  }
}

export function setClockLoop(on: boolean) {
  clockWanted = on;
  if (on) resumeClockLoop();
  else pauseClockLoop();
}

/** The separate Clock sound on/off switch in the UI. */
export function setClockEnabled(on: boolean) {
  clockEnabledPref = on;
  if (on) resumeClockLoop();
  else pauseClockLoop();
}

export function resumeClockLoop() {
  if (!clockWanted || !clockEnabledPref || !enabled) return;
  const audio = ensureClockAudio();
  if (!audio) return;
  applyClockVolume();
  if (audio.paused) void audio.play().catch(() => {});
}

function pauseClockLoop() {
  if (!clockAudio) return;
  try {
    clockAudio.pause();
  } catch {
    // ignore
  }
}

// A tiny silent WAV used only to prime the shared effect element
// inside a user-gesture handler (the iOS unlock).
const SILENT_WAV =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

/** Called on the player's first tap or key press anywhere: browsers
 *  only allow audio after a user gesture. This MUST run synchronously
 *  inside the gesture handler. It (1) creates/resumes the WebAudio
 *  context used by the synthesized UI sounds, (2) primes the shared
 *  effect element by playing a silent clip on it — after that, iOS
 *  lets that element play real sounds from any callback — and
 *  (3) starts/resumes the clock, waves, and fireplace loops. */
export function unlockAudio() {
  // (1) WebAudio context — creating/resuming it inside this gesture
  // handler is also what makes the GainNode routing audible on iOS.
  ensureAudioContext();
  // (2) Prime the shared effect element.
  const el = ensureEffectAudio();
  if (el && !audioUnlocked) {
    try {
      if (el.paused) {
        el.src = SILENT_WAV;
        setElementLevel(el, 0);
        void el
          .play()
          .then(() => {
            audioUnlocked = true;
            // Only pause if the element is still playing the silent
            // prime — never cut off a real effect that started first.
            if (el.src === SILENT_WAV || el.src.endsWith(SILENT_WAV)) {
              try {
                el.pause();
                el.currentTime = 0;
              } catch {
                // ignore
              }
              setElementLevel(el, effectVolume());
            }
          })
          .catch(() => {
            // Still blocked; the next gesture retries.
          });
      } else {
        audioUnlocked = true;
      }
    } catch {
      // ignore — retried on the next gesture
    }
  }
  // (2b) Prime the Pet shop music element the same way, while she is
  // NOT in the shop, so a first entry that arrives asynchronously
  // (Auto Walk) can still start the shop music on iPhone. Silent,
  // once, and never while the music is wanted or playing.
  primeCuddlyMusic();
  // (2b2) Same for the café music element, while she is NOT in the
  // café, so entering it asynchronously (Auto Walk) can still
  // start the piano on iPhone.
  primeCafeMusic();
  // (2c) Same for the general background music element, for the
  // times it is switched off right now: prime it silently inside
  // this gesture so turning Background music on later (or leaving
  // the pet shop) can start it on iPhone without waiting for another tap.
  primeGeneralBackgroundMusic();
  // (3) Background channels resume WITHOUT restarting: tapping or
  // selecting things must never start a loop over. The general
  // background music starts here too, inside this first gesture —
  // browsers will not let it start before she has tapped something.
  resumeClockLoop();
  resumeWavesLoop();
  resumeFireplaceLoop();
  resumeCuddlyMusic();
  resumeCafeMusic();
  resumeGeneralBackgroundMusic();
}

/** Plain-language snapshot of the audio state for the status line in
 *  the UI, so Selena can check with VoiceOver whether sound is really
 *  working — and see a clear message when it is blocked. */
export function getAudioStatus(): {
  unlocked: boolean;
  effectPlaying: boolean;
  effectVolume: number;
  wavesPlaying: boolean;
  wavesVolume: number;
  clockVolume: number;
} {
  return {
    unlocked: audioUnlocked,
    effectPlaying: Boolean(effectAudio && !effectAudio.paused && !effectAudio.ended),
    effectVolume: elementLevel(effectAudio, 0),
    wavesPlaying: wavesOn && wavesPlaying,
    wavesVolume: wavesVolumeLevel,
    clockVolume: clockVolumeLevel,
  };
}

/** Duck the clock to a whisper while VoiceOver speaks an announcement,
 *  then ease it back up. Called by every announcement in the App. */
export function duckClock(ms = 3000) {
  if (!clockAudio || clockAudio.paused) return;
  clockDucked = true;
  applyClockVolume();
  window.clearTimeout(duckTimer);
  duckTimer = window.setTimeout(() => {
    clockDucked = false;
    applyClockVolume();
  }, ms);
}

/** Snapshot of the clock loop for checks: is it actually playing? */
export function getClockState(): { exists: boolean; paused: boolean; ended: boolean; loop: boolean; volume: number } {
  if (!clockAudio) return { exists: false, paused: true, ended: false, loop: false, volume: 0 };
  return {
    exists: true,
    paused: clockAudio.paused,
    ended: clockAudio.ended,
    loop: clockAudio.loop,
    // The REAL applied loudness (the gain on iPhone; element.volume
    // reads 1 there once the element is gain-wired).
    volume: elementLevel(clockAudio, clockBaseVolume()),
  };
}

/** One listen to the clock — the loop is already ticking at home, so
 *  this just makes sure it's running. Resolves immediately. */
export function playClock(): Promise<void> {
  resumeClockLoop();
  return wait(600);
}

// --- Beach waves (Marina Coast: music + waves, no weather) -----------------
// Selena picked soft wave recordings Beach 2, 3, 5, 7, 8, 10, 11,
// and 13 to loop all the time, mixed up so they are not repetitive,
// with no gaps and as real as possible. Two persistent elements
// crossfade into each other near the end of each 12-second clip, so
// the waves never stop and never chop. The waves have their OWN
// loudness (Waves loudness slider + steppers) and on/off switch,
// duck to a whisper under announcements, and play under the music
// everywhere — Marina Coast is a beach town, and the ocean is
// always there. No weather soundscape anymore.

import beach2Url from "./assets/sounds/beach-2.mp3";
import beach3Url from "./assets/sounds/beach-3.mp3";
import beach5Url from "./assets/sounds/beach-5.mp3";
import beach7Url from "./assets/sounds/beach-7.mp3";
import beach8Url from "./assets/sounds/beach-8.mp3";
import beach10Url from "./assets/sounds/beach-10.mp3";
import beach11Url from "./assets/sounds/beach-11.mp3";
import beach13Url from "./assets/sounds/beach-13.mp3";
import fireplaceUrl from "./assets/sounds/fireplace-crackle.mp3";
import doorRegularUrl from "./assets/sounds/door-regular.mp3";
import bookChosenUrl from "./assets/sounds/book-chosen.mp3";
import cuddlyThatHappySongUrl from "./assets/sounds/cuddly-that-happy-song.mp3";
import cuddlyMonkeysUrl from "./assets/sounds/cuddly-monkeys-spinning-monkeys.mp3";
import cuddlyMerryGoUrl from "./assets/sounds/cuddly-merry-go.mp3";
import cuddlyCarefreeUrl from "./assets/sounds/cuddly-carefree.mp3";
import cuddlyWholesomeUrl from "./assets/sounds/cuddly-wholesome.mp3";
import cuddlyRainbowsUrl from "./assets/sounds/cuddly-rainbows.mp3";
import backgroundCheeryMondayUrl from "./assets/sounds/background-cheery-monday.mp3";
import backgroundGeorgeStreetShuffleUrl from "./assets/sounds/background-george-street-shuffle.mp3";
import brightlyFancyUrl from "./assets/sounds/brightly-fancy.mp3";
import cafeGymnopedieUrl from "./assets/sounds/cafe-gymnopedie-no-1.mp3";
import cafeCoolVibesUrl from "./assets/sounds/cafe-cool-vibes.mp3";
import cafeVibingOverVenusUrl from "./assets/sounds/cafe-vibing-over-venus.mp3";
// Selena's 2026-12-28 picks (full Kevin MacLeod tracks, CC BY 4.0):
// Song 45 Chee Zee Beach, 57 Feelin Good, 72 Dreamy Flashback,
// 75 Water Lily, 76 Frozen Star play all over; Song 53 Beach Party
// (pet shop only), 55 Hep Cats and 60 Teddy Bear Waltz (pets) play
// in the pet shop rotation.
import backgroundCheeZeeBeachUrl from "./assets/sounds/background-chee-zee-beach.mp3";
import backgroundFeelinGoodUrl from "./assets/sounds/background-feelin-good.mp3";
import backgroundDreamyFlashbackUrl from "./assets/sounds/background-dreamy-flashback.mp3";
import backgroundWaterLilyUrl from "./assets/sounds/background-water-lily.mp3";
import backgroundFrozenStarUrl from "./assets/sounds/background-frozen-star.mp3";
import cuddlyBeachPartyUrl from "./assets/sounds/cuddly-beach-party.mp3";
import cuddlyHepCatsUrl from "./assets/sounds/cuddly-hep-cats.mp3";
import cuddlyTeddyBearWaltzUrl from "./assets/sounds/cuddly-teddy-bear-waltz.mp3";

const WAVES_TRACKS: { label: string; url: string }[] = [
  { label: "small waves arriving on the sand", url: beach2Url },
  { label: "foam and froth close up on the sand", url: beach3Url },
  { label: "small waves on rocks at the beach", url: beach5Url },
  { label: "gentle waves with a distant gull", url: beach7Url },
  { label: "gentle waves with a light breeze", url: beach8Url },
  { label: "small waves going back to the ocean", url: beach10Url },
  { label: "waves with tern calls overhead", url: beach11Url },
  { label: "gentle waves with fizzing bubbles", url: beach13Url },
];

let wavesOn = true;
let wavesPlaying = false;
let wavesElements: (HTMLAudioElement | null)[] = [null, null];
let wavesActive = 0;
let wavesOrder: number[] = [];
let wavesOrderPos = 0;
let wavesCrossfading = false;
// Waves loudness: its OWN level (0..1), default 0.4 — soft waves
// under the music, clearly there, never covering VoiceOver.
let wavesVolumeLevel = 0.4;
let wavesDucked = false;
let wavesDuckTimer: number | undefined;
const WAVES_DUCK_RATIO = 0.25;

function wavesBaseVolume() {
  return wavesVolumeLevel * (wavesDucked ? WAVES_DUCK_RATIO : 1) * callDuckFactor();
}

function applyWavesVolume() {
  const el = wavesElements[wavesActive];
  if (el && !wavesCrossfading) setElementLevel(el, wavesBaseVolume());
}

/** The Waves loudness slider/steppers in the UI (0..1). Waves only. */
export function setWavesVolume(v: number) {
  wavesVolumeLevel = Math.max(0, Math.min(1, v));
  applyWavesVolume();
}

export function getWavesVolume() {
  return wavesVolumeLevel;
}

function shuffledWavesOrder(): number[] {
  const order = WAVES_TRACKS.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = order[i]!;
    order[i] = order[j]!;
    order[j] = tmp;
  }
  return order;
}

function nextWavesTrack(): { label: string; url: string } {
  if (wavesOrderPos >= wavesOrder.length) {
    const last = wavesOrder[wavesOrder.length - 1];
    wavesOrder = shuffledWavesOrder();
    // No immediate repeat across reshuffles.
    if (wavesOrder[0] === last && wavesOrder.length > 1) {
      const tmp = wavesOrder[0]!;
      wavesOrder[0] = wavesOrder[1]!;
      wavesOrder[1] = tmp;
    }
    wavesOrderPos = 0;
  }
  const index = wavesOrder[wavesOrderPos] ?? 0;
  wavesOrderPos += 1;
  return WAVES_TRACKS[index] ?? WAVES_TRACKS[0]!;
}

function ensureWavesElement(slot: number): HTMLAudioElement | null {
  try {
    if (!wavesElements[slot]) {
      const el = document.createElement("audio");
      el.id = `marina-waves-${slot}`;
      el.loop = false;
      el.preload = "auto";
      el.setAttribute("aria-hidden", "true");
      el.style.display = "none";
      document.body.appendChild(el);
      el.addEventListener("timeupdate", () => {
        if (slot !== wavesActive || wavesCrossfading || !wavesOn || !enabled) return;
        if (el.duration && el.duration - el.currentTime < 1.6) {
          void crossfadeWaves();
        }
      });
      el.addEventListener("ended", () => {
        if (slot === wavesActive && wavesOn && enabled && !wavesCrossfading) {
          void crossfadeWaves(true);
        }
      });
      wavesElements[slot] = el;
    }
    return wavesElements[slot];
  } catch {
    return null;
  }
}

async function crossfadeWaves(immediate = false) {
  if (wavesCrossfading) return;
  wavesCrossfading = true;
  const fromSlot = wavesActive;
  const toSlot = 1 - wavesActive;
  const from = wavesElements[fromSlot];
  const to = ensureWavesElement(toSlot);
  if (!to) { wavesCrossfading = false; return; }
  const track = nextWavesTrack();
  try {
    to.src = track.url;
    setElementLevel(to, 0);
    await to.play();
    wavesPlaying = true;
    audioUnlocked = true;
  } catch {
    wavesCrossfading = false;
    return;
  }
  wavesActive = toSlot;
  const steps = immediate ? 4 : 16;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    // Re-read the base each step so call ducking / loudness changes
    // land even in the middle of a crossfade.
    const base = wavesBaseVolume();
    setElementLevel(to, base * t);
    if (from) setElementLevel(from, base * (1 - t));
    await wait(90);
  }
  if (from) {
    try { from.pause(); } catch { /* ignore */ }
  }
  wavesCrossfading = false;
  applyWavesVolume();
}

function playWaves() {
  const el = ensureWavesElement(wavesActive);
  if (!el) return;
  try {
    if (!el.src) {
      el.src = nextWavesTrack().url;
    }
    applyWavesVolume();
    if (el.paused) {
      void el
        .play()
        .then(() => { wavesPlaying = true; audioUnlocked = true; })
        .catch(() => { wavesPlaying = false; });
    } else {
      wavesPlaying = true;
    }
  } catch {
    wavesPlaying = false;
  }
}

export function setWavesEnabled(on: boolean) {
  wavesOn = on;
  if (on) {
    if (!enabled) return;
    playWaves();
  } else {
    pauseWavesLoop();
  }
}

export function isWavesEnabled() {
  return wavesOn;
}

export function resumeWavesLoop() {
  if (!wavesOn || !enabled) return;
  playWaves();
}

function pauseWavesLoop() {
  wavesPlaying = false;
  for (const el of wavesElements) {
    if (el) {
      try { el.pause(); } catch { /* ignore */ }
    }
  }
}

/** Duck the waves to a whisper while VoiceOver speaks. */
export function duckWaves(ms = 3000) {
  const el = wavesElements[wavesActive];
  if (!el || el.paused) return;
  wavesDucked = true;
  applyWavesVolume();
  window.clearTimeout(wavesDuckTimer);
  wavesDuckTimer = window.setTimeout(() => {
    wavesDucked = false;
    applyWavesVolume();
  }, ms);
}

/** Snapshot of the waves loop for checks. */
export function getWavesState(): { exists: boolean; paused: boolean; volume: number } {
  const el = wavesElements[wavesActive];
  if (!el) return { exists: false, paused: true, volume: 0 };
  return {
    exists: true,
    paused: el.paused,
    volume: elementLevel(el, wavesBaseVolume()),
  };
}

// --- The fireplace (luxury apartments only) --------------------------------
// A built-in fireplace in luxury apartments: while it's lit, a real
// crackling-fire loop plays on its own persistent element — pops,
// snaps, and a warm fire bed — at the master sound level, ducking
// under announcements like the other background loops. Lighting and
// putting out are the App's job; this module just runs the loop.

let fireplaceLit = false;
let fireplaceAudio: HTMLAudioElement | null = null;
let fireplaceDucked = false;
let fireplaceDuckTimer: number | undefined;
const FIREPLACE_DUCK_RATIO = 0.3;

function fireplaceBaseVolume() {
  return effectVolume() * 0.85 * (fireplaceDucked ? FIREPLACE_DUCK_RATIO : 1) * (dictationQuiet ? 0 : 1);
}

function applyFireplaceVolume() {
  if (!fireplaceAudio) return;
  setElementLevel(fireplaceAudio, fireplaceBaseVolume());
}

function ensureFireplaceAudio(): HTMLAudioElement | null {
  try {
    if (!fireplaceAudio) {
      fireplaceAudio = document.createElement("audio");
      fireplaceAudio.id = "frost-fireplace-loop";
      fireplaceAudio.src = fireplaceUrl;
      fireplaceAudio.loop = true;
      fireplaceAudio.preload = "auto";
      fireplaceAudio.setAttribute("aria-hidden", "true");
      fireplaceAudio.style.display = "none";
      document.body.appendChild(fireplaceAudio);
    }
    applyFireplaceVolume();
    return fireplaceAudio;
  } catch {
    return null;
  }
}

/** Light (true) or put out (false) the fireplace loop. */
export function setFireplaceLit(lit: boolean) {
  fireplaceLit = lit;
  if (lit) resumeFireplaceLoop();
  else pauseFireplaceLoop();
}

export function isFireplaceLit() {
  return fireplaceLit;
}

export function resumeFireplaceLoop() {
  if (!fireplaceLit || !enabled) return;
  const el = ensureFireplaceAudio();
  if (!el) return;
  applyFireplaceVolume();
  if (el.paused) void el.play().catch(() => {});
}

function pauseFireplaceLoop() {
  if (!fireplaceAudio) return;
  try {
    fireplaceAudio.pause();
  } catch {
    // ignore
  }
}

/** Duck the fire to a whisper while VoiceOver speaks. */
export function duckFireplace(ms = 3000) {
  if (!fireplaceAudio || fireplaceAudio.paused) return;
  fireplaceDucked = true;
  applyFireplaceVolume();
  window.clearTimeout(fireplaceDuckTimer);
  fireplaceDuckTimer = window.setTimeout(() => {
    fireplaceDucked = false;
    applyFireplaceVolume();
  }, ms);
}

// --- One-shot recordings added with the weather update ---------------------

/** A regular, realistic door opening and closing — latch, a soft
 *  creak and swing, then the close and latch. Used for shops and
 *  places around town. (Her apartment front door keeps her chosen
 *  key-in-door recording, playKeyDoor.) Resolves when it has ended,
 *  so announcements always come after the door sound. */
export function playDoor(): Promise<void> {
  return playRecording(doorRegularUrl);
}

// The ice cream truck has NO sound (Selena, Dec 2026: "let's take out
// the ice cream truck sound"). The truck still rolls past and can be
// called and bought from — it is announced in words, silently. There
// is deliberately no truck audio element, loop, or duck here.

// --- the pet shop music rotation ------------------------------------
// Selena picked six FULL songs for the pet shop, by ear, so the
// shop music is not one song looping and getting repetitive:
//   Ballad 2  "That Happy Song" — Joystock (the whistling one)
//   Ballad 13 "Monkeys Spinning Monkeys" — Kevin MacLeod
//   Ballad 16 "Merry Go" — Kevin MacLeod (the merry-go-round one)
//   Ballad 18 "Carefree" — Kevin MacLeod
//   Ballad 25 "Wholesome" — Kevin MacLeod
//   Ballad 31 "Brightly Fancy" — Kevin MacLeod (picked for
//     everywhere, so it is also in the general rotation below)
// Rejected / unpicked ballads (5–12, 14, 15, 17, 19, 20) are NOT here.
// Credits for all six are shown inside the pet shop in the App.
//
// The six songs play in a shuffled order — every song plays once
// before any repeats, and a reshuffle never puts the same song twice
// in a row — on their own persistent element, ONLY while she is
// inside the pet shop. Leaving pauses the song where it is; coming back
// resumes it, so re-entering does not restart the same song over and
// over. A song ending advances the rotation by itself: no React
// state changes, no re-render, no polling — the page stays still for
// VoiceOver. Loudness follows the master Sound volume steppers
// through the WebAudio gain routing (iOS ignores element.volume),
// the Sound effects on/off switch stops and resumes it, and it ducks
// to a whisper under every announcement so it never covers speech.

const CUDDLY_TRACKS: { title: string; url: string }[] = [
  { title: "That Happy Song", url: cuddlyThatHappySongUrl },
  { title: "Monkeys Spinning Monkeys", url: cuddlyMonkeysUrl },
  { title: "Merry Go", url: cuddlyMerryGoUrl },
  { title: "Carefree", url: cuddlyCarefreeUrl },
  { title: "Wholesome", url: cuddlyWholesomeUrl },
  { title: "Brightly Fancy", url: brightlyFancyUrl },
  { title: "Rainbows", url: cuddlyRainbowsUrl },
  { title: "Beach Party", url: cuddlyBeachPartyUrl },
  { title: "Hep Cats", url: cuddlyHepCatsUrl },
  { title: "Teddy Bear Waltz", url: cuddlyTeddyBearWaltzUrl },
];

let cuddlyAudio: HTMLAudioElement | null = null;
let cuddlyWanted = false;
// The Background music setting (Settings tab): the player's own
// on/off for game background music — the general Marina Coast
// rotation everywhere outside the pet shop and the café, the the pet shop
// rotation inside the shop, and the café songs inside the café.
// Separate from the master Sound effects switch, which
// still stops everything.
let backgroundMusicOn = true;
// Music loudness: its OWN level (0..1), default 0.8, set by the
// Music quieter/louder steppers in Settings and persisted there.
// It multiplies the master Sound volume and each place's music
// level (city / the pet shop / café), so Selena can tune ALL the music
// against the weather and VoiceOver by ear, separately from sound
// effects, the clock, and the weather. Raised defaults (Dec 2026):
// the old city level (0.22 of master, under 0.4 weather) was
// inaudible to her on iPhone.
let musicVolumeLevel = 0.8;
let cuddlyPrimed = false;
let cuddlyLoadedUrl: string | null = null;
let cuddlyQueue: number[] = [];
let cuddlyQueuePos = 0;
let cuddlyConsecutiveErrors = 0;
// Shop-music level: a strong fraction of master Sound volume times
// the Music loudness setting, so the shop songs are clearly audible
// over the (now quiet) weather, at one constant level — no ducking
// under announcements (that pumping is what Selena asked to remove).
const CUDDLY_LEVEL = 0.9;

function cuddlyBaseVolume() {
  return masterVolume * musicVolumeLevel * CUDDLY_LEVEL * callDuckFactor();
}

function applyCuddlyVolume() {
  if (!cuddlyAudio) return;
  setElementLevel(cuddlyAudio, cuddlyBaseVolume());
}

/** A fresh shuffled playing order. When reshuffling after a full
 *  round, the first song is never the one that just finished. */
function shuffledCuddlyQueue(avoidFirst: number | null): number[] {
  const order = CUDDLY_TRACKS.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = order[i] as number;
    order[i] = order[j] as number;
    order[j] = tmp;
  }
  if (avoidFirst !== null && order.length > 1 && order[0] === avoidFirst) {
    const tmp = order[0] as number;
    order[0] = order[1] as number;
    order[1] = tmp;
  }
  return order;
}

function currentCuddlyTrack(): { title: string; url: string } {
  if (cuddlyQueue.length === 0) {
    cuddlyQueue = shuffledCuddlyQueue(null);
    cuddlyQueuePos = 0;
  }
  const index = cuddlyQueue[cuddlyQueuePos] ?? 0;
  return CUDDLY_TRACKS[index] ?? (CUDDLY_TRACKS[0] as { title: string; url: string });
}

function loadCuddlyTrack(el: HTMLAudioElement) {
  const track = currentCuddlyTrack();
  if (cuddlyLoadedUrl !== track.url) {
    cuddlyLoadedUrl = track.url;
    el.src = track.url;
    try {
      el.dataset.cuddlyTrack = track.title;
    } catch {
      // ignore
    }
  }
}

function playCuddlyElement(el: HTMLAudioElement) {
  applyCuddlyVolume();
  if (!el.paused) return;
  void el
    .play()
    .then(() => {
      cuddlyPrimed = true;
      cuddlyConsecutiveErrors = 0;
      audioUnlocked = true;
    })
    .catch(() => {
      // Blocked or interrupted — the next tap (unlockAudio) or the
      // next effect finishing retries via resumeCuddlyMusic().
    });
}

/** Move to the next song in the rotation and play it, if she is
 *  still inside the pet shop with sound on. Called when a song ends (or
 *  fails to load) — touches no React state, so nothing re-renders. */
function advanceCuddlyTrack() {
  const finished = cuddlyQueue[cuddlyQueuePos] ?? null;
  cuddlyQueuePos += 1;
  if (cuddlyQueuePos >= cuddlyQueue.length) {
    cuddlyQueue = shuffledCuddlyQueue(finished);
    cuddlyQueuePos = 0;
  }
  if (!cuddlyAudio) return;
  cuddlyLoadedUrl = null;
  loadCuddlyTrack(cuddlyAudio);
  try {
    cuddlyAudio.currentTime = 0;
  } catch {
    // ignore
  }
  if (cuddlyWanted && enabled && backgroundMusicOn) playCuddlyElement(cuddlyAudio);
}

function ensureCuddlyAudio(): HTMLAudioElement | null {
  try {
    if (!cuddlyAudio) {
      cuddlyAudio = document.createElement("audio");
      cuddlyAudio.id = "frost-cuddly-music";
      cuddlyAudio.loop = false;
      cuddlyAudio.preload = "auto";
      cuddlyAudio.setAttribute("aria-hidden", "true");
      cuddlyAudio.style.display = "none";
      cuddlyAudio.addEventListener("ended", () => {
        cuddlyConsecutiveErrors = 0;
        advanceCuddlyTrack();
      });
      cuddlyAudio.addEventListener("error", () => {
        // Skip a song that will not load; give up quietly after a
        // full round of failures instead of spinning forever.
        cuddlyConsecutiveErrors += 1;
        if (cuddlyConsecutiveErrors < CUDDLY_TRACKS.length) advanceCuddlyTrack();
      });
      document.body.appendChild(cuddlyAudio);
    }
    return cuddlyAudio;
  } catch {
    return null;
  }
}

/** Prime the music element with silence inside a user gesture (see
 *  unlockAudio), so iPhone lets it start later even when entering
 *  the pet shop happens asynchronously, like an Auto Walk arrival. */
function primeCuddlyMusic() {
  if (cuddlyPrimed || cuddlyWanted || !enabled || !backgroundMusicOn) return;
  const el = ensureCuddlyAudio();
  if (!el || !el.paused || cuddlyLoadedUrl) return;
  try {
    el.src = SILENT_WAV;
    setElementLevel(el, 0);
    void el
      .play()
      .then(() => {
        cuddlyPrimed = true;
        // Only pause if the element is still on the silent prime —
        // never cut off a song that started in the meantime.
        if (!cuddlyLoadedUrl && (el.src === SILENT_WAV || el.src.endsWith(SILENT_WAV))) {
          try {
            el.pause();
            el.currentTime = 0;
          } catch {
            // ignore
          }
          applyCuddlyVolume();
        }
      })
      .catch(() => {
        // Still blocked; the next gesture retries.
      });
  } catch {
    // ignore — retried on the next gesture
  }
}

/** She walked into the pet shop: start (or resume) the rotation.
 *  Resuming keeps the same song at the same spot; a fresh visit after
 *  a song finished while she was out starts the next song. The
 *  general Marina Coast background music pauses while she is inside:
 *  the shop's own six songs take over, never both at once. */
export function startCuddlyMusic() {
  cuddlyWanted = true;
  pauseGeneralBackgroundMusic();
  if (!enabled || !backgroundMusicOn) return;
  const el = ensureCuddlyAudio();
  if (!el) return;
  loadCuddlyTrack(el);
  playCuddlyElement(el);
}

/** Pick the rotation back up if the phone paused it (an effect
 *  playing, sound switched back on, a tap unlocking audio) — only
 *  while she is inside the pet shop. Never restarts the song. */
export function resumeCuddlyMusic() {
  if (!cuddlyWanted || !enabled || !backgroundMusicOn || !cuddlyAudio) return;
  loadCuddlyTrack(cuddlyAudio);
  playCuddlyElement(cuddlyAudio);
}

/** She left the pet shop: the shop music stops, keeping its
 *  place for next time instead of restarting from the beginning,
 *  and the general Marina Coast background music picks back up
 *  where it left off. */
export function stopCuddlyMusic() {
  cuddlyWanted = false;
  pauseCuddlyMusic();
  resumeGeneralBackgroundMusic();
}

function pauseCuddlyMusic() {
  if (!cuddlyAudio) return;
  try {
    cuddlyAudio.pause();
  } catch {
    // ignore
  }
  applyCuddlyVolume();
}

/** Music stays at ONE constant level (Selena, Dec 2026: the music
 *  kept going low then high then low — announcement ducking was
 *  pumping). Announcements no longer change music loudness at all;
 *  the Music loudness slider/steppers in Settings are the one
 *  control. Kept as a no-op that re-applies the steady level. */
export function duckCuddlyMusic(_ms = 4500) {
  applyCuddlyVolume();
}

/** The Background music setting from the Settings tab. Turning it
 *  off stops ALL background music immediately, wherever she is —
 *  the general Marina Coast rotation, the the pet shop rotation, and the
 *  café songs alike; turning it back on resumes whichever belongs
 *  where she is now (the shop songs inside the pet shop, the café songs
 *  inside the café, the general songs everywhere else). Sound
 *  effects, the clock, and the weather are untouched. */
export function setBackgroundMusicEnabled(on: boolean) {
  backgroundMusicOn = on;
  if (!on) {
    pauseCuddlyMusic();
    pauseCafeMusic();
    pauseGeneralBackgroundMusic();
  } else {
    resumeCuddlyMusic();
    resumeCafeMusic();
    resumeGeneralBackgroundMusic();
  }
}

export function isBackgroundMusicEnabled() {
  return backgroundMusicOn;
}

/** The Music loudness steppers in Settings (0..1). Moves ALL the
 *  music at once — the general Marina Coast rotation, the the pet shop
 *  rotation, and the café songs — through the WebAudio gain routing
 *  (iOS ignores element.volume), applied immediately inside the tap.
 *  Sound effects, the clock, and the weather are untouched. */
export function setMusicVolume(v: number) {
  musicVolumeLevel = Math.max(0, Math.min(1, v));
  applyCuddlyVolume();
  applyCafeVolume();
  applyGeneralBackgroundVolume();
}

export function getMusicVolume() {
  return musicVolumeLevel;
}

/** Snapshot of the the pet shop rotation for checks: which song, playing? */
export function getCuddlyMusicState(): { exists: boolean; paused: boolean; title: string; volume: number } {
  if (!cuddlyAudio) return { exists: false, paused: true, title: currentCuddlyTrack().title, volume: 0 };
  return {
    exists: true,
    paused: cuddlyAudio.paused,
    title: currentCuddlyTrack().title,
    volume: elementLevel(cuddlyAudio, cuddlyBaseVolume()),
  };
}

// --- Café music ----------------------------------------------------------
// Selena picked three songs for the café:
//   Café 1 "Gymnopedie No. 1" — Kevin MacLeod, warm solo piano
//   Café 6 "Cool Vibes" — Kevin MacLeod, slow jazz trio with
//     vibraphone
//   Café 8 "Vibing Over Venus" — Kevin MacLeod, jazzy café lounge
// Café 2-5 and 7 were NOT picked and are NOT here. Credits for all
// three are shown inside the café and in Settings in the App.
//
// The three songs play in a shuffled order — every song plays once
// before any repeats, and a reshuffle never puts the same song
// twice in a row — on their own persistent element, ONLY while she
// is inside the café. Leaving pauses the song where it is; coming
// back resumes it. A song ending advances the rotation by itself:
// no React state, no re-render, no polling — the page stays still
// for VoiceOver. Inside the café the general Marina Coast
// background music pauses and the café songs own the air; leaving
// picks the general songs back up. Loudness follows the master
// Sound volume steppers through the WebAudio gain routing (iOS
// ignores element.volume), both the Sound effects switch and the
// Settings Background music switch stop and resume it, and it
// ducks to a whisper under every announcement so it never covers
// speech.

const CAFE_TRACKS: { title: string; url: string }[] = [
  { title: "Gymnopedie No. 1", url: cafeGymnopedieUrl },
  { title: "Cool Vibes", url: cafeCoolVibesUrl },
  { title: "Vibing Over Venus", url: cafeVibingOverVenusUrl },
];

let cafeAudio: HTMLAudioElement | null = null;
let cafeWanted = false;
let cafePrimed = false;
let cafeLoadedUrl: string | null = null;
let cafeQueue: number[] = [];
let cafeQueuePos = 0;
let cafeConsecutiveErrors = 0;
// Café-music level: a strong fraction of master Sound volume times
// the Music loudness setting, so the piano and jazz are clearly
// audible over the (now quiet) weather, at one constant level — no
// ducking under announcements.
const CAFE_LEVEL = 0.9;

function cafeBaseVolume() {
  return masterVolume * musicVolumeLevel * CAFE_LEVEL * callDuckFactor();
}

function applyCafeVolume() {
  if (!cafeAudio) return;
  setElementLevel(cafeAudio, cafeBaseVolume());
}

/** A fresh shuffled playing order. When reshuffling after a full
 *  round, the first song is never the one that just finished. */
function shuffledCafeQueue(avoidFirst: number | null): number[] {
  const order = CAFE_TRACKS.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = order[i] as number;
    order[i] = order[j] as number;
    order[j] = tmp;
  }
  if (avoidFirst !== null && order.length > 1 && order[0] === avoidFirst) {
    const tmp = order[0] as number;
    order[0] = order[1] as number;
    order[1] = tmp;
  }
  return order;
}

function currentCafeTrack(): { title: string; url: string } {
  if (cafeQueue.length === 0) {
    cafeQueue = shuffledCafeQueue(null);
    cafeQueuePos = 0;
  }
  const index = cafeQueue[cafeQueuePos] ?? 0;
  return CAFE_TRACKS[index] ?? (CAFE_TRACKS[0] as { title: string; url: string });
}

function loadCafeTrack(el: HTMLAudioElement) {
  const track = currentCafeTrack();
  if (cafeLoadedUrl !== track.url) {
    cafeLoadedUrl = track.url;
    el.src = track.url;
    try {
      el.dataset.cafeTrack = track.title;
    } catch {
      // ignore
    }
  }
}

/** Move to the next song in the rotation and play it, if she is
 *  still inside the café with sound on. Called when a song ends
 *  (or fails to load) — touches no React state, so nothing
 *  re-renders. */
function advanceCafeTrack() {
  const finished = cafeQueue[cafeQueuePos] ?? null;
  cafeQueuePos += 1;
  if (cafeQueuePos >= cafeQueue.length) {
    cafeQueue = shuffledCafeQueue(finished);
    cafeQueuePos = 0;
  }
  if (!cafeAudio) return;
  cafeLoadedUrl = null;
  loadCafeTrack(cafeAudio);
  try {
    cafeAudio.currentTime = 0;
  } catch {
    // ignore
  }
  if (cafeWanted && enabled && backgroundMusicOn) playCafeElement(cafeAudio);
}

function playCafeElement(el: HTMLAudioElement) {
  applyCafeVolume();
  if (!el.paused) return;
  void el
    .play()
    .then(() => {
      cafePrimed = true;
      cafeConsecutiveErrors = 0;
      audioUnlocked = true;
    })
    .catch(() => {
      // Blocked or interrupted — the next tap (unlockAudio) or the
      // next effect finishing retries via resumeCafeMusic().
    });
}

function ensureCafeAudio(): HTMLAudioElement | null {
  try {
    if (!cafeAudio) {
      cafeAudio = document.createElement("audio");
      cafeAudio.id = "frost-cafe-music";
      cafeAudio.loop = false;
      cafeAudio.addEventListener("ended", () => {
        cafeConsecutiveErrors = 0;
        advanceCafeTrack();
      });
      cafeAudio.addEventListener("error", () => {
        // Skip a song that will not load; give up quietly after a
        // full round of failures instead of spinning forever.
        cafeConsecutiveErrors += 1;
        if (cafeConsecutiveErrors < CAFE_TRACKS.length) advanceCafeTrack();
      });
      cafeAudio.preload = "auto";
      cafeAudio.setAttribute("aria-hidden", "true");
      cafeAudio.style.display = "none";
      document.body.appendChild(cafeAudio);
    }
    return cafeAudio;
  } catch {
    return null;
  }
}

/** Prime the café music element with silence inside a user gesture
 *  (see unlockAudio), so iPhone lets it start later even when
 *  entering the café happens asynchronously, like an Auto Walk
 *  arrival. */
function primeCafeMusic() {
  if (cafePrimed || cafeWanted || !enabled || !backgroundMusicOn) return;
  const el = ensureCafeAudio();
  if (!el || !el.paused || cafeLoadedUrl) return;
  try {
    el.src = SILENT_WAV;
    setElementLevel(el, 0);
    void el
      .play()
      .then(() => {
        cafePrimed = true;
        // Only pause if the element is still on the silent prime —
        // never cut off a café song if it started in the meantime.
        if (!cafeLoadedUrl && (el.src === SILENT_WAV || el.src.endsWith(SILENT_WAV))) {
          try {
            el.pause();
            el.currentTime = 0;
          } catch {
            // ignore
          }
          applyCafeVolume();
        }
      })
      .catch(() => {
        // Still blocked; the next gesture retries.
      });
  } catch {
    // ignore — retried on the next gesture
  }
}

/** She walked into the café: start (or resume) the rotation.
 *  Resuming keeps the same song at the same spot. The general
 *  Marina Coast background music pauses while she is inside: the
 *  café songs take over, never both at once. */
export function startCafeMusic() {
  cafeWanted = true;
  pauseGeneralBackgroundMusic();
  if (!enabled || !backgroundMusicOn) return;
  const el = ensureCafeAudio();
  if (!el) return;
  loadCafeTrack(el);
  playCafeElement(el);
}

/** Pick the café music back up if the phone paused it (an effect
 *  playing, sound switched back on, a tap unlocking audio) —
 *  only while she is inside the café. Never restarts it. */
export function resumeCafeMusic() {
  if (!cafeWanted || !enabled || !backgroundMusicOn || !cafeAudio) return;
  loadCafeTrack(cafeAudio);
  playCafeElement(cafeAudio);
}

/** She left the café: the music stops, keeping its place for
 *  next time instead of restarting from the beginning, and the
 *  general Marina Coast background music picks back up where it
 *  left off. */
export function stopCafeMusic() {
  cafeWanted = false;
  pauseCafeMusic();
  resumeGeneralBackgroundMusic();
}

function pauseCafeMusic() {
  if (!cafeAudio) return;
  try {
    cafeAudio.pause();
  } catch {
    // ignore
  }
  applyCafeVolume();
}

/** Music stays at ONE constant level (Selena, Dec 2026: the music
 *  kept going low then high then low — announcement ducking was
 *  pumping). Announcements no longer change music loudness at all;
 *  the Music loudness slider/steppers in Settings are the one
 *  control. Kept as a no-op that re-applies the steady level. */
export function duckCafeMusic(_ms = 4500) {
  applyCafeVolume();
}

/** Snapshot of the café rotation for checks: which song, playing? */
export function getCafeMusicState(): { exists: boolean; paused: boolean; title: string; volume: number } {
  if (!cafeAudio) return { exists: false, paused: true, title: currentCafeTrack().title, volume: 0 };
  return {
    exists: true,
    paused: cafeAudio.paused,
    title: currentCafeTrack().title,
    volume: elementLevel(cafeAudio, cafeBaseVolume()),
  };
}

// --- General Marina Coast background music -------------------------------
// Selena picked three FULL songs by ear for the background of the game
// itself — at home, on the street, and in places around the city:
//   Ballad 21 "Cheery Monday" — Kevin MacLeod (the bouncy one)
//   Ballad 23 "George Street Shuffle" — Kevin MacLeod (the jazz one)
//   Ballad 31 "Brightly Fancy" — Kevin MacLeod (picked for
//     everywhere, so it is also in the the pet shop rotation above)
// Ballads 22 and 24 were not picked and are NOT here. Credits for
// all three are shown in Settings in the App.
//
// The three songs take turns on their own persistent element, each
// playing all the way through before the next starts, so the same
// song never plays twice in a row. Inside the pet shop this
// rotation PAUSES where it is and the shop's own six songs take
// over, and inside the café its own three songs take over
// instead; leaving either picks the general song back up at the same
// spot. It sits clearly OVER the weather soundscape (turned down to
// 15% by default in Dec 2026 after Selena said she could not hear
// the music and asked for the weather to be turned down), follows
// the master Sound volume and the Music loudness steppers through
// the WebAudio gain routing (iOS ignores element.volume), stops and
// resumes with both the Sound effects
// switch and the Settings Background music switch, and ducks to a
// whisper under every announcement so it never covers VoiceOver.
// A song ending advances the rotation by itself: no React state
// changes, no re-render, no polling — the page stays still.

const BACKGROUND_TRACKS: { title: string; url: string }[] = [
  { title: "Cheery Monday", url: backgroundCheeryMondayUrl },
  { title: "George Street Shuffle", url: backgroundGeorgeStreetShuffleUrl },
  { title: "Brightly Fancy", url: brightlyFancyUrl },
  { title: "Chee Zee Beach", url: backgroundCheeZeeBeachUrl },
  { title: "Feelin Good", url: backgroundFeelinGoodUrl },
  { title: "Dreamy Flashback", url: backgroundDreamyFlashbackUrl },
  { title: "Water Lily", url: backgroundWaterLilyUrl },
  { title: "Frozen Star", url: backgroundFrozenStarUrl },
];

let backgroundAudio: HTMLAudioElement | null = null;
let backgroundPrimed = false;
let backgroundLoadedUrl: string | null = null;
// Start on any of the songs, then take turns in order — never the
// same song twice in a row.
let backgroundIndex = Math.floor(Math.random() * BACKGROUND_TRACKS.length);
let backgroundConsecutiveErrors = 0;
// Clearly audible on purpose (Dec 2026): at the old 0.22 level,
// under weather at 40%, Selena could not hear the city music at
// all. Now master (90%) x Music loudness (80%) x 0.75 puts the
// songs well over the weather (15% by default), at one constant
// level with no ducking under announcements. The Music quieter/louder
// steppers in Settings tune it by ear.
const BACKGROUND_LEVEL = 0.75;

function backgroundBaseVolume() {
  return masterVolume * musicVolumeLevel * BACKGROUND_LEVEL * callDuckFactor();
}

function applyGeneralBackgroundVolume() {
  if (!backgroundAudio) return;
  setElementLevel(backgroundAudio, backgroundBaseVolume());
}

function currentBackgroundTrack(): { title: string; url: string } {
  return BACKGROUND_TRACKS[backgroundIndex] ?? (BACKGROUND_TRACKS[0] as { title: string; url: string });
}

function loadBackgroundTrack(el: HTMLAudioElement) {
  const track = currentBackgroundTrack();
  if (backgroundLoadedUrl !== track.url) {
    backgroundLoadedUrl = track.url;
    el.src = track.url;
    try {
      el.dataset.backgroundTrack = track.title;
    } catch {
      // ignore
    }
  }
}

function playBackgroundElement(el: HTMLAudioElement) {
  applyGeneralBackgroundVolume();
  if (!el.paused) return;
  void el
    .play()
    .then(() => {
      backgroundPrimed = true;
      backgroundConsecutiveErrors = 0;
      audioUnlocked = true;
    })
    .catch(() => {
      // Blocked or interrupted — the next tap (unlockAudio) or the
      // next effect finishing retries via resumeGeneralBackgroundMusic().
    });
}

/** Move to the next song and play it, if she is still outside
 *  the pet shop with background music on. Called when a song ends (or
 *  fails to load) — touches no React state, so nothing re-renders. */
function advanceBackgroundTrack() {
  backgroundIndex = (backgroundIndex + 1) % BACKGROUND_TRACKS.length;
  if (!backgroundAudio) return;
  backgroundLoadedUrl = null;
  loadBackgroundTrack(backgroundAudio);
  try {
    backgroundAudio.currentTime = 0;
  } catch {
    // ignore
  }
  if (!cuddlyWanted && !cafeWanted && enabled && backgroundMusicOn) playBackgroundElement(backgroundAudio);
}

function ensureBackgroundAudio(): HTMLAudioElement | null {
  try {
    if (!backgroundAudio) {
      backgroundAudio = document.createElement("audio");
      backgroundAudio.id = "frost-background-music";
      backgroundAudio.loop = false;
      backgroundAudio.preload = "auto";
      backgroundAudio.setAttribute("aria-hidden", "true");
      backgroundAudio.style.display = "none";
      backgroundAudio.addEventListener("ended", () => {
        backgroundConsecutiveErrors = 0;
        advanceBackgroundTrack();
      });
      backgroundAudio.addEventListener("error", () => {
        // Skip a song that will not load; give up quietly after a
        // full round of failures instead of spinning forever.
        backgroundConsecutiveErrors += 1;
        if (backgroundConsecutiveErrors < BACKGROUND_TRACKS.length) advanceBackgroundTrack();
      });
      document.body.appendChild(backgroundAudio);
    }
    return backgroundAudio;
  } catch {
    return null;
  }
}

/** Prime the music element with silence inside a user gesture (see
 *  unlockAudio), so iPhone lets it start later even when the start
 *  happens asynchronously — leaving the pet shop, or switching Background
 *  music back on. Skipped when the real song is about to start in
 *  this same gesture; resumeGeneralBackgroundMusic() handles that. */
function primeGeneralBackgroundMusic() {
  if (backgroundPrimed) return;
  if (!cuddlyWanted && !cafeWanted && enabled && backgroundMusicOn) return;
  const el = ensureBackgroundAudio();
  if (!el || !el.paused || backgroundLoadedUrl) return;
  try {
    el.src = SILENT_WAV;
    setElementLevel(el, 0);
    void el
      .play()
      .then(() => {
        backgroundPrimed = true;
        // Only pause if the element is still on the silent prime —
        // never cut off a song that started in the meantime.
        if (!backgroundLoadedUrl && (el.src === SILENT_WAV || el.src.endsWith(SILENT_WAV))) {
          try {
            el.pause();
            el.currentTime = 0;
          } catch {
            // ignore
          }
          applyGeneralBackgroundVolume();
        }
      })
      .catch(() => {
        // Still blocked; the next gesture retries.
      });
  } catch {
    // ignore — retried on the next gesture
  }
}

/** Pick the general rotation back up — first tap, leaving the pet shop,
 *  Background music or Sound effects switched back on, an effect
 *  finishing. Only while she is OUTSIDE the pet shop; inside the shop the
 *  shop's own songs own the air. Never restarts the song. */
export function resumeGeneralBackgroundMusic() {
  if (cuddlyWanted || cafeWanted || !enabled || !backgroundMusicOn) return;
  const el = ensureBackgroundAudio();
  if (!el) return;
  loadBackgroundTrack(el);
  playBackgroundElement(el);
}

function pauseGeneralBackgroundMusic() {
  if (!backgroundAudio) return;
  try {
    backgroundAudio.pause();
  } catch {
    // ignore
  }
  applyGeneralBackgroundVolume();
}

/** Music stays at ONE constant level (Selena, Dec 2026: the music
 *  kept going low then high then low — announcement ducking was
 *  pumping). Announcements no longer change music loudness at all;
 *  the Music loudness slider/steppers in Settings are the one
 *  control. Kept as a no-op that re-applies the steady level. */
export function duckBackgroundMusic(_ms = 4500) {
  applyGeneralBackgroundVolume();
}

/** Snapshot of the general rotation for checks: which song, playing? */
export function getBackgroundMusicState(): { exists: boolean; paused: boolean; title: string; volume: number } {
  if (!backgroundAudio) return { exists: false, paused: true, title: currentBackgroundTrack().title, volume: 0 };
  return {
    exists: true,
    paused: backgroundAudio.paused,
    title: currentBackgroundTrack().title,
    volume: elementLevel(backgroundAudio, backgroundBaseVolume()),
  };
}

/** Selena's final chosen book recording ("Perfect"): a hardcover
 *  book on the table, opening, and the page-drag turn at double
 *  speed, looped four times. Used for BOTH reading a book and
 *  browsing books — at the library, at Supreme Reads — bookstore,
 *  and at home. Resolves when it has fully ended, so announcements
 *  always come after the sound. */
export function playBookOpen(): Promise<void> {
  return playRecording(bookChosenUrl);
}

/** Browsing books uses the exact same chosen recording. */
export function playPageTurns(): Promise<void> {
  return playRecording(bookChosenUrl);
}


// --- Selena's picked kitchen / bakery / effect recordings -----------------
// Every file below is one Selena auditioned by number and picked, copied
// byte-for-byte from her chosen recordings. Rejected/unpicked numbers are
// NOT here. Each plays short (trimmed) through the shared effect element
// and resolves when it ends, so announcements always come after the sound.
import flourScoopUrl from "./assets/sounds/flour-4.mp3";
import whiskUrl from "./assets/sounds/kitchen-2.mp3";
import doughMixUrl from "./assets/sounds/kitchen-4.mp3";
import milkPourUrl from "./assets/sounds/kitchen-5.mp3";
import eggCrackUrl from "./assets/sounds/egg-crack.mp3";
import ovenOpenUrl from "./assets/sounds/oven-open.mp3";
import ovenCloseUrl from "./assets/sounds/oven-close.mp3";
import timerDingUrl from "./assets/sounds/kitchen-8.mp3";
import baggingUrl from "./assets/sounds/kitchen-9.mp3";
import trayPutDownUrl from "./assets/sounds/tray-put-down.mp3";
import baconFryUrl from "./assets/sounds/kitchen-15.mp3";
import registerBeepsUrl from "./assets/sounds/kitchen-16.mp3";
import espressoUrl from "./assets/sounds/kitchen-18.mp3";
import shopBellUrl from "./assets/sounds/kitchen-20.mp3";
import cardboardPackUrl from "./assets/sounds/kitchen-21.mp3";
import spreadingUrl from "./assets/sounds/kitchen-22.mp3";
import rollingDoughUrl from "./assets/sounds/kitchen-23.mp3";
import fridgeOpenUrl from "./assets/sounds/fridge-open.mp3";
import fridgeCloseUrl from "./assets/sounds/fridge-close.mp3";
import dishwasherUrl from "./assets/sounds/kitchen-28.mp3";
import sinkRinseUrl from "./assets/sounds/kitchen-29.mp3";
import breadSliceUrl from "./assets/sounds/kitchen-30.mp3";
import toasterUrl from "./assets/sounds/kitchen-31.mp3";
import kettleUrl from "./assets/sounds/kettle-short-v2.mp3";
import popcornUrl from "./assets/sounds/kitchen-34.mp3";
import canOpenerUrl from "./assets/sounds/kitchen-35.mp3";
import cerealFlakeUrl from "./assets/sounds/kitchen-37.mp3";
import chipsCrunchUrl from "./assets/sounds/chips-crunch-final.mp3";
import platesStackUrl from "./assets/sounds/kitchen-40.mp3";
import sweepingUrl from "./assets/sounds/kitchen-42.mp3";
import doorKnockingUrl from "./assets/sounds/door-knocking.mp3";
import soupBoilUrl from "./assets/sounds/kitchen-50.mp3";
import grillSausageUrl from "./assets/sounds/kitchen-52.mp3";
import peelingUrl from "./assets/sounds/kitchen-54.mp3";
import squeezeFruitUrl from "./assets/sounds/kitchen-56.mp3";
import juicePourUrl from "./assets/sounds/juice-pour-v2.mp3";
import eggFryUrl from "./assets/sounds/kitchen-61.mp3";
import pastaBoilUrl from "./assets/sounds/kitchen-62.mp3";
import sodaFizzUrl from "./assets/sounds/kitchen-63.mp3";
import cookieScoopUrl from "./assets/sounds/kitchen-64.mp3";
import grilledCheeseUrl from "./assets/sounds/kitchen-67.mp3";
import cerealRoundUrl from "./assets/sounds/kitchen-72.mp3";
import boingUrl from "./assets/sounds/boing.mp3";
import tadaFanfareUrl from "./assets/sounds/tada-fanfare.mp3";
import sparkleRingtoneUrl from "./assets/sounds/sparkle-ringtone-loop4.mp3";

export type KitchenSound =
  | "flour-scoop" | "whisk" | "dough-mix" | "milk-pour" | "egg-crack"
  | "oven-open" | "oven-close" | "timer-ding" | "bagging" | "tray"
  | "bacon-fry" | "register-beeps" | "espresso" | "shop-bell"
  | "cardboard-pack" | "spreading" | "rolling-dough" | "fridge-open"
  | "fridge-close" | "dishwasher" | "sink-rinse" | "bread-slice"
  | "toaster" | "kettle" | "popcorn" | "can-opener" | "cereal-flake"
  | "chips-crunch" | "plates-stack" | "sweeping" | "knocking"
  | "soup-boil" | "grill-sausage" | "peeling" | "squeeze-fruit"
  | "juice-pour" | "egg-fry" | "pasta-boil" | "soda-fizz" | "cookie-scoop"
  | "grilled-cheese" | "cereal-round" | "boing" | "fanfare" | "phone-ring";

const KITCHEN_SOUNDS: Record<KitchenSound, { url: string; maxMs?: number }> = {
  "flour-scoop": { url: flourScoopUrl, maxMs: 3000 },
  whisk: { url: whiskUrl, maxMs: 2600 },
  "dough-mix": { url: doughMixUrl, maxMs: 2600 },
  "milk-pour": { url: milkPourUrl, maxMs: 2200 },
  "egg-crack": { url: eggCrackUrl },
  "oven-open": { url: ovenOpenUrl },
  "oven-close": { url: ovenCloseUrl },
  "timer-ding": { url: timerDingUrl, maxMs: 5200 },
  bagging: { url: baggingUrl, maxMs: 2600 },
  tray: { url: trayPutDownUrl },
  "bacon-fry": { url: baconFryUrl, maxMs: 3000 },
  "register-beeps": { url: registerBeepsUrl, maxMs: 3200 },
  espresso: { url: espressoUrl, maxMs: 3200 },
  "shop-bell": { url: shopBellUrl, maxMs: 2800 },
  "cardboard-pack": { url: cardboardPackUrl, maxMs: 2600 },
  spreading: { url: spreadingUrl, maxMs: 2400 },
  "rolling-dough": { url: rollingDoughUrl, maxMs: 2600 },
  "fridge-open": { url: fridgeOpenUrl },
  "fridge-close": { url: fridgeCloseUrl },
  dishwasher: { url: dishwasherUrl, maxMs: 3000 },
  "sink-rinse": { url: sinkRinseUrl, maxMs: 2600 },
  "bread-slice": { url: breadSliceUrl, maxMs: 2600 },
  toaster: { url: toasterUrl },
  kettle: { url: kettleUrl },
  popcorn: { url: popcornUrl, maxMs: 3000 },
  "can-opener": { url: canOpenerUrl, maxMs: 3000 },
  "cereal-flake": { url: cerealFlakeUrl, maxMs: 2600 },
  "chips-crunch": { url: chipsCrunchUrl, maxMs: 3800 },
  "plates-stack": { url: platesStackUrl, maxMs: 2400 },
  sweeping: { url: sweepingUrl, maxMs: 3000 },
  knocking: { url: doorKnockingUrl },
  "soup-boil": { url: soupBoilUrl, maxMs: 3000 },
  "grill-sausage": { url: grillSausageUrl, maxMs: 3000 },
  peeling: { url: peelingUrl, maxMs: 2600 },
  "squeeze-fruit": { url: squeezeFruitUrl, maxMs: 2600 },
  "juice-pour": { url: juicePourUrl },
  "egg-fry": { url: eggFryUrl, maxMs: 3000 },
  "pasta-boil": { url: pastaBoilUrl, maxMs: 3000 },
  "soda-fizz": { url: sodaFizzUrl, maxMs: 3200 },
  "cookie-scoop": { url: cookieScoopUrl, maxMs: 2600 },
  "grilled-cheese": { url: grilledCheeseUrl, maxMs: 3000 },
  "cereal-round": { url: cerealRoundUrl, maxMs: 2600 },
  boing: { url: boingUrl },
  fanfare: { url: tadaFanfareUrl },
  "phone-ring": { url: sparkleRingtoneUrl },
};

/** Play one of Selena's picked kitchen/bakery/effect recordings, short,
 *  resolving when it ends so the announcement follows the sound. */

const PICKED = import.meta.glob("./assets/sounds/{eat,hosp}-*.mp3", { eager: true, query: "?url", import: "default" }) as Record<string,string>;
export function playPicked(name: string): Promise<void> {
  const url = PICKED[`./assets/sounds/${name}.mp3`];
  return url ? playRecording(url, 4000) : wait(300);
}
/** Eating/drinking matched to the food (Selena, 2027-01-01: "eating
 *  only plays the soup sound whatever I eat"). Only her picked real
 *  recordings (2026-12-30: 2, 3, 4, 8, 13, 14, 15, 17, 26):
 *  crunchy = cracker 2/3, crispy sandwich 4, biscuit 14, crispbread
 *  15, carrot 17; soup = sipping soup 8; drink = gulp 13, sipping
 *  water 26; soft food rotates crispy sandwich 4 / biscuit 14 bites
 *  gently — never the soup sound unless it is soup. */
export function eatSoundFor(food: string, bite = 0): string {
  const f = food.toLowerCase();
  if (/soup|broth|ramen|noodle soup|stew|chowder|bisque|pozole|caldo/.test(f)) return "eat-8";
  if (/juice|soda|cola|coffee|tea|milk(?! shake)|water|drink|lemonade|cocoa|hot chocolate|boba|smoothie|shake|punch|ginger ale|root beer|sparkling/.test(f) && !/cereal|oatmeal|pancake|cookie|cake|toast|sandwich/.test(f))
    return bite % 2 === 0 ? "eat-26" : "eat-13";
  if (/cereal|granola|chip|crisp|cracker|cookie|popcorn|pretzel|nacho|taco|tostada|churro|carrot|apple|toast|bacon|crunch|biscuit|wafer|nuts|almond|cashew|pistachio|peanut(?! butter)|jerky|chicharron|shell|crust|fries|fried|nugget/.test(f)) {
    const crunchy = ["eat-2", "eat-3", "eat-14", "eat-15", "eat-4", "eat-17", "eat-2", "eat-14"];
    return crunchy[bite % crunchy.length]!;
  }
  if (/yogurt|pudding|ice cream|flan|jello|gelatin|oatmeal|mashed|avocado|banana|berries|strawberr|peach|pear|mango|melon|grapes|soft|creamy|cheese(?!.*cracker)|egg|omelette|pancake|waffle|rice|pasta|spaghetti|macaroni|beans|burrito|sandwich|burger|chicken|beef|pork|salmon|fish|shrimp|meat|pizza|lasagna|enchilada|quesadilla|torta|concha|donut|cake|pie|brownie|cupcake|muffin|bread|roll|bagel|croissant/.test(f)) {
    const soft = ["eat-4", "eat-14", "eat-4", "eat-15", "eat-4", "eat-14", "eat-4", "eat-15"];
    return soft[bite % soft.length]!;
  }
  const mixed = ["eat-4", "eat-14", "eat-15", "eat-2", "eat-4", "eat-14", "eat-3", "eat-15"];
  return mixed[bite % mixed.length]!;
}
export function playFoodBite(food: string, bite = 0): Promise<void> {
  return playPicked(eatSoundFor(food, bite));
}
/** Little running feet when a child runs around at home. */
export function playKidRunning(): Promise<void> {
  return playRecording(kidRunningUrl, 2200);
}
export function playKitchenSound(kind: KitchenSound): Promise<void> {
  const entry = KITCHEN_SOUNDS[kind];
  return playRecording(entry.url, entry.maxMs);
}
export const playBoing = () => playKitchenSound("boing");
export const playFanfare = () => playKitchenSound("fanfare");
export const playPhoneRing = () => playKitchenSound("phone-ring");
export const playShopBell = () => playKitchenSound("shop-bell");
/** Quick bag rustle (Selena, 2026-12-29: bagging was very slow) —
 *  a short rustle, not the full 2.6-second recording per item. */
export const playBagging = (maxMs = 900) => playRecording(baggingUrl, maxMs);
/** Register beeps: short for one scan, the full recording for auto scan. */
export function playRegisterBeeps(full = false): Promise<void> {
  return playRecording(registerBeepsUrl, full ? undefined : 3200);
}

// --- Synthesized UI sounds (no chosen recording yet) ------------------------
// Short and quiet, and each returns a promise that resolves once the
// sound is over, so announcements can be sequenced after them too.

const synthLevel = () => 0.35 + masterVolume * 0.6;

/** The one shared AudioContext (also used for the gain routing). */
function audio(): AudioContext | null {
  if (!enabled) return null;
  return ensureAudioContext();
}

function tone(
  ac: AudioContext,
  start: number,
  freq: number,
  dur: number,
  type: OscillatorType,
  gainPeak: number,
  freqEnd?: number,
  levelScale?: number,
) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, start + dur);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(gainPeak * (levelScale ?? synthLevel()), start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

function noise(
  ac: AudioContext,
  start: number,
  dur: number,
  filterType: BiquadFilterType,
  freqFrom: number,
  freqTo: number,
  gainPeak: number,
) {
  const length = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freqFrom, start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqTo), start + dur);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(gainPeak * synthLevel(), start + dur * 0.2);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(start);
  src.stop(start + dur + 0.05);
}

/** Checkout scanner beep. */
export function playBeep(): Promise<void> {
  const ac = audio();
  if (!ac) return Promise.resolve();
  tone(ac, ac.currentTime, 1560, 0.11, "square", 0.13);
  return wait(220);
}

/** A shopping bag rustling as an item goes in. */
export function playRustle(): Promise<void> {
  const ac = audio();
  if (!ac) return Promise.resolve();
  const t = ac.currentTime;
  noise(ac, t, 0.16, "bandpass", 2600, 1800, 0.15);
  noise(ac, t + 0.13, 0.14, "bandpass", 3200, 2200, 0.12);
  noise(ac, t + 0.26, 0.2, "bandpass", 2200, 1400, 0.1);
  return wait(550);
}

/** A soft, happy two-note chime (payment approved, checkout done). */
export function playChime(): Promise<void> {
  const ac = audio();
  if (!ac) return Promise.resolve();
  const t = ac.currentTime;
  tone(ac, t, 880, 0.18, "sine", 0.16);
  tone(ac, t + 0.14, 1318, 0.3, "sine", 0.16);
  return wait(550);
}

/** The talking mirror's chime, at Mirror loudness only. Stronger
 *  than the general chime so it is clearly audible at the 90%
 *  default, and it finishes before the verdict announcement. */
export function playMirrorChime(): Promise<void> {
  const ac = audio();
  if (!ac) return Promise.resolve();
  const t = ac.currentTime;
  tone(ac, t, 880, 0.18, "sine", 0.3, undefined, mirrorVolumeLevel);
  tone(ac, t + 0.14, 1318, 0.3, "sine", 0.3, undefined, mirrorVolumeLevel);
  return wait(550);
}

/** The talking mirror's OWN picked voice (Selena, 2026-12-29: "do
 *  we even have a voice picked out or did you just completely
 *  scratch that"). Princess Voice 5 — elegant and smooth — is the
 *  voice she chose, and it was sitting in the bundle unplayed while
 *  only a chime and a text announcement happened. Now the mirror
 *  speaks in her voice first, in full, at Mirror loudness, through
 *  the same persistent unlocked audio element as every recording —
 *  then the exact verdict is announced assertively, so what she
 *  hears is her mirror talking, then precisely what it judged.
 *  ACCURACY (2026-12-29): the sample sentence names a pink skirt
 *  whatever is worn, so this plays ONLY as the Settings sample —
 *  never before a verdict, or the mirror sounds inaccurate. */
export function playMirrorVoice(): Promise<void> {
  return playRecording(princessVoiceUrl, undefined, Math.max(0.05, mirrorVolumeLevel));
}

/** The talking mirror actually TALKS (Selena, 2026-12-28: "the
 *  talking mirror is still not talking"). A real spoken voice reads
 *  the verdict aloud at Mirror loudness, choosing the warmest
 *  available voice. This runs inside the player's tap, so iPhone
 *  allows it. The verdict text also stays on the page and in the
 *  announcement log, so nothing depends on this voice alone. */
let mirrorVoicePrimed = false;
/** iPhone only lets speechSynthesis start from a real tap. Prime it
 *  synchronously inside the player's tap (a silent, instant utterance),
 *  so the verdict can speak after the mirror chime finishes. Without
 *  this, speaking after an awaited chime is silently dropped on iOS —
 *  the chime was heard and the mirror never talked. */
export function primeMirrorVoice(): void {
  try {
    if (mirrorVoicePrimed || !("speechSynthesis" in window)) return;
    mirrorVoicePrimed = true;
    const synth = window.speechSynthesis;
    synth.getVoices();
    const primer = new SpeechSynthesisUtterance(" ");
    primer.volume = 0;
    primer.rate = 10;
    synth.speak(primer);
    synth.resume();
  } catch {
    // Speech unavailable — the verdict text still announces.
  }
}

export function speakMirrorVerdict(text: string): boolean {
  try {
    if (!("speechSynthesis" in window)) return false;
    const synth = window.speechSynthesis;
    // Do NOT cancel() right before speak(): on iOS that can swallow
    // the new utterance entirely. Only clear a stuck queue.
    if (synth.speaking || synth.pending) synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.volume = Math.max(0.1, Math.min(1, mirrorVolumeLevel));
    utterance.rate = 0.96;
    utterance.pitch = 1.08;
    const voices = synth.getVoices();
    const preferred = ["Samantha", "Karen", "Moira", "Tessa", "Victoria", "Zira", "Google US English"];
    const voice =
      preferred.map((name) => voices.find((v) => v.name.includes(name))).find(Boolean) ??
      voices.find((v) => v.lang.startsWith("en") && /female|woman/i.test(v.name)) ??
      voices.find((v) => v.lang.startsWith("en"));
    if (voice) utterance.voice = voice;
    synth.resume();
    synth.speak(utterance);
    synth.resume();
    return true;
  } catch {
    return false;
  }
}

/** A small UI click. */
export function playClick(): Promise<void> {
  const ac = audio();
  if (!ac) return Promise.resolve();
  tone(ac, ac.currentTime, 660, 0.06, "triangle", 0.1);
  return wait(120);
}

/** A friendly knock at the door — Selena's picked door-knocking recording (five knocks, twice). */
export function playKnock(): Promise<void> {
  return playKitchenSound("knocking");
}

/** Cooking on the stove: a soft, friendly sizzle (filtered noise),
 *  synthesized like the bag rustle — a cue under the narration, not a
 *  claimed recording. */
export function playSizzle(): Promise<void> {
  const ac = audio();
  if (!ac) return Promise.resolve();
  const t = ac.currentTime;
  noise(ac, t, 0.7, "highpass", 4200, 3600, 0.06);
  noise(ac, t + 0.15, 0.5, "bandpass", 5200, 4300, 0.05);
  noise(ac, t + 0.45, 0.45, "highpass", 4600, 3800, 0.05);
  return wait(1100);
}

/** The elevator arriving: one soft, low ding — a single tone, not a
 *  chime melody (the clock has no chimes, ever; this is the elevator). */
export function playElevator(): Promise<void> {
  const ac = audio();
  if (!ac) return Promise.resolve();
  tone(ac, ac.currentTime, 1046, 0.35, "sine", 0.1);
  return wait(500);
}

/** Eating: Selena's picked real recordings, matched to the food
 *  when a food is named; a gentle soft bite otherwise. Never the
 *  old synthesized clinks, never soup for everything. */
let eatBiteCount = 0;
export function playEat(food = ""): Promise<void> {
  return playFoodBite(food || "soft sandwich", eatBiteCount++);
}

/** A soft lullaby-ish fade for sleep. */
export function playSleep(): Promise<void> {
  const ac = audio();
  if (!ac) return Promise.resolve();
  const t = ac.currentTime;
  tone(ac, t, 523, 0.5, "sine", 0.05);
  tone(ac, t + 0.4, 440, 0.5, "sine", 0.05);
  tone(ac, t + 0.8, 349, 0.9, "sine", 0.05);
  return wait(1800);
}

/** Plays the effect for an activity and resolves when it is over, so
 *  the caller can announce only after the sound has stopped. */
export function playActivitySound(sound: string, shoeSound: string): Promise<void> {
  switch (sound) {
    case "shower": return playShower();
    case "slide": return playSlideDoor();
    case "clock": return playClock();
    case "doorbell": return playDoorbell();
    case "keydoor": return playKeyDoor();
    case "hottub": return playHotTub();
    case "toilet": return playToilet();
    case "eat": return playEat();
    case "sleep": return playSleep();
    case "click": return playClick();
    case "car": return playCar();
    case "swim": return playShower();
    case "knock": return playKnock();
    case "elevator": return playElevator();
    case "sizzle": return playSizzle();
    case "door": return playDoor();
    case "book": return playBookOpen();
    case "beep": return playBeep();
    case "rustle": return playBagging();
    case "boing": return playBoing();
    case "fanfare": return playFanfare();
    case "phone-ring": return playPhoneRing();
    case "shop-bell": return playShopBell();
    case "bagging": return playBagging();
    case "register-beeps": return playRegisterBeeps();
    case "knocking": return playKnock();
    case "sweeping": return playKitchenSound("sweeping");
    case "dishwasher": return playKitchenSound("dishwasher");
    case "fridge-open": return playKitchenSound("fridge-open");
    case "fridge-close": return playKitchenSound("fridge-close");
    case "none": return wait(50);
    default: return sound in KITCHEN_SOUNDS ? playKitchenSound(sound as KitchenSound) : playShortStep(shoeSound);
  }
}
