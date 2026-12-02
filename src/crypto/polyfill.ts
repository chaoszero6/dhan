/** Ensure globalThis.crypto.getRandomValues exists (Hermes) — backed by expo-crypto's native CSPRNG. */
import { getRandomValues, randomUUID } from 'expo-crypto';

const g = globalThis as unknown as { crypto?: Record<string, unknown> };
if (!g.crypto) g.crypto = {};
if (typeof g.crypto.getRandomValues !== 'function') g.crypto.getRandomValues = getRandomValues as unknown;
if (typeof g.crypto.randomUUID !== 'function') g.crypto.randomUUID = randomUUID as unknown;
