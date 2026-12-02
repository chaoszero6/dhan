/**
 * JS bridge to the local Expo native module `modules/spend-capture` (Android only).
 * Returns null on iOS, web and Expo Go — every caller must handle that.
 */
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

import type { RawMessage } from '@/engine/spendParse/parse';

export interface AcceleratorInfo {
  /** what LiteRT actually bound the classifier to */
  classifier: 'npu' | 'gpu' | 'cpu' | 'unavailable';
  npuVendor?: 'qualcomm' | 'mediatek' | 'google' | 'unknown';
  /** Gemini Nano via ML Kit GenAI (AICore) */
  geminiNano: 'available' | 'downloadable' | 'downloading' | 'unavailable';
  /** Gemma via LiteRT-LM (downloaded on demand) */
  gemma: 'ready' | 'not_downloaded' | 'unavailable';
  soc?: string;
}

export interface ClassifyResult {
  label: string;
  confidence: number;
  accelerator: 'npu' | 'gpu' | 'cpu';
}

interface SpendCaptureNative {
  hasSmsPermission(): Promise<boolean>;
  requestSmsPermission(): Promise<boolean>;
  isNotificationAccessGranted(): Promise<boolean>;
  openNotificationAccessSettings(): Promise<void>;
  setCaptureEnabled(sms: boolean, notifications: boolean, packages: string[]): Promise<void>;
  /** Reads inbox messages newer than `sinceMs` from bank-like senders (one-time backfill). */
  readSmsInbox(sinceMs: number, limit: number): Promise<RawMessage[]>;
  /** Pops queued messages captured in the background by the receiver/listener. */
  drainQueue(): Promise<RawMessage[]>;
  getAcceleratorInfo(): Promise<AcceleratorInfo>;
  classify(text: string): Promise<ClassifyResult | null>;
  /** Strict-JSON extraction with an on-device LLM (Gemini Nano → Gemma). Returns JSON string or null. */
  llmExtract(prompt: string): Promise<string | null>;
  /** Downloads a Gemma .litertlm model (Wi-Fi only) from the URL configured in Settings. */
  downloadGemma(url?: string): Promise<boolean>;
}

let mod: SpendCaptureNative | null | undefined;

export function spendCapture(): SpendCaptureNative | null {
  if (mod !== undefined) return mod;
  mod = Platform.OS === 'android' ? requireOptionalNativeModule<SpendCaptureNative>('SpendCapture') : null;
  return mod;
}

export function captureSupported(): boolean {
  return spendCapture() !== null;
}
