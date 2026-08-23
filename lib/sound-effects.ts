import { AppState } from "react-native";
import type { AudioPlayer } from "expo-audio";

export type SoundEffect =
  | "success"
  | "transition"
  | "remove"
  | "error"
  | "refresh"
  | "notification";

const sources: Record<SoundEffect, number> = {
  success: require("../assets/audio/success-pop.mp3"),
  transition: require("../assets/audio/transition-swoosh.mp3"),
  remove: require("../assets/audio/remove.mp3"),
  error: require("../assets/audio/error-notification.mp3"),
  refresh: require("../assets/audio/refresh.mp3"),
  notification: require("../assets/audio/notification_push.mp3"),
};

const volumes: Record<SoundEffect, number> = {
  success: 0.62,
  transition: 0.42,
  remove: 0.48,
  error: 0.56,
  refresh: 0.4,
  notification: 0.65,
};

const players = new Map<SoundEffect, AudioPlayer>();
const effects = Object.keys(sources) as SoundEffect[];
type AudioApi = typeof import("expo-audio");
let audioApiPromise: Promise<AudioApi | null> | null = null;
let audioModePromise: Promise<void> | null = null;

function loadAudioApi() {
  audioApiPromise ??= import("expo-audio").catch(() => null);
  return audioApiPromise;
}

function configureAudio(api: AudioApi) {
  audioModePromise ??= api.setAudioModeAsync({
    playsInSilentMode: false,
    interruptionMode: "mixWithOthers",
    allowsRecording: false,
    shouldPlayInBackground: false,
    shouldRouteThroughEarpiece: false,
  }).catch(() => undefined);
  return audioModePromise;
}

function getPlayer(api: AudioApi, effect: SoundEffect) {
  const cached = players.get(effect);
  if (cached) return cached;
  const player = api.createAudioPlayer(sources[effect], {
    updateInterval: 1000,
    keepAudioSessionActive: false,
  });
  player.volume = volumes[effect];
  players.set(effect, player);
  return player;
}

/** Warm up the native audio session without blocking the first user action. */
export function primeSounds() {
  if (AppState.currentState !== "active") return;
  void loadAudioApi().then(async (api) => {
    if (!api) return;
    await configureAudio(api);
    effects.forEach((effect) => {
      try {
        getPlayer(api, effect);
      } catch {
        // Expo Go may not expose every native audio module. Playback remains optional.
      }
    });
  });
}

/** Play a short UI sound without blocking the current interaction. */
export function playSound(effect: SoundEffect) {
  if (AppState.currentState !== "active") return;
  void loadAudioApi().then(async (api) => {
    if (!api) return;
    await configureAudio(api);
    try {
      const player = getPlayer(api, effect);
      // currentTime is synchronous and avoids waiting on seekTo for short UI sounds.
      player.currentTime = 0;
      player.play();
    } catch {
      // Sound is a progressive enhancement. A missing native audio session
      // must never break a transaction, form, or navigation action.
    }
  });
}
