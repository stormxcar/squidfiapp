export const MAX_PIN_ATTEMPTS = 5;
export const PIN_LOCK_DURATION_MS = 30_000;

export type PinAttemptState = {
  attempts: number;
  lockedUntil: number | null;
};

export function normalizePinAttemptState(state: PinAttemptState, now = Date.now()): PinAttemptState {
  if (state.lockedUntil && state.lockedUntil <= now) return { attempts: 0, lockedUntil: null };
  return { attempts: Math.max(0, Math.min(MAX_PIN_ATTEMPTS, state.attempts)), lockedUntil: state.lockedUntil };
}

export function recordPinFailure(state: PinAttemptState, now = Date.now()) {
  const current = normalizePinAttemptState(state, now);
  const attempts = current.attempts + 1;
  if (attempts >= MAX_PIN_ATTEMPTS) {
    return { state: { attempts: MAX_PIN_ATTEMPTS, lockedUntil: now + PIN_LOCK_DURATION_MS }, remainingAttempts: 0 };
  }
  return { state: { attempts, lockedUntil: null }, remainingAttempts: MAX_PIN_ATTEMPTS - attempts };
}

export function pinLockSeconds(state: PinAttemptState, now = Date.now()) {
  return state.lockedUntil && state.lockedUntil > now ? Math.ceil((state.lockedUntil - now) / 1000) : 0;
}
