# Dhan — personal finance for Indian households

A local-first Expo / React Native app to track savings, loans and spending, run Indian-specific calculators, keep ID documents in an encrypted vault, and get rule-based guidance like *"I have ₹10,000 — what should I do?"*.

Everything stays on the phone. Cloud sync is optional and end-to-end encrypted.

## What's inside

| Area | Highlights |
|---|---|
| **First-run wizard** | 13 animated steps: you, income (with inline tax-regime check), fixed costs, what you own, loans, safety net, goals, risk quiz with a live allocation donut, app lock, auto-tracking, sync, then a review screen and a "money snapshot" reveal. Resumable; reopen from Settings to update. |
| **Dashboard** | Net worth (tap for ₹12.3L / ₹12,34,567), asset-allocation donut with % per class and drill-down, "vs target" drift, health score, emergency-fund ring, upcoming SIP/EMI/chit/renewal dates, top actions. |
| **Wealth** | 22 holding types, including multiple SIPs with step-up projections, jeweller gold schemes, registered and private chits, NPS (equity split), EPF/PPF/SSY, FD/RD, money lent, real estate and crypto. Plus loans and insurance. |
| **Spend** | Fast manual entry, recurring rules, budgets, needs/wants/save split by income tier, leak detection (spikes, small UPI spends, subscriptions, over-budget), "safe to spend today", streaks, CSV statement import, and **automatic capture from bank SMS and payment-app notifications on Android**. |
| **Calculators** | SIP, step-up SIP, lumpsum, goal, SWP, CAGR, home/car/personal loan (amortisation, prepayment simulator, tax benefit), loan comparison, rent vs buy, gold scheme, chit fund (IRR), NPS, PPF, SSY, EPF, FD, RD, retirement, emergency fund, income tax old vs new (FY 2026-27), inflation. |
| **Advisor** | Priority ladder: expensive debt → emergency fund → insurance → short goals → long-term mix tilted toward your allocation drift. Gives a ₹ split with reasons, a health-score breakdown, next actions and short lessons. Educational, not SEBI-registered advice. |
| **Vault** | Aadhaar, PAN, passport, DL, policies, bank, demat, property and more. AES-256-GCM with a scrypt-wrapped key, separate PIN, optional biometric unlock, auto-lock, lockout after 5 wrong PINs, screenshot blocking, masked numbers, and a clipboard that clears after 30s. Photos are encrypted at rest. |
| **Sync / backup** | Nextcloud and other WebDAV servers, Google Drive (hidden app folder), OneDrive (app folder), or an offline `.enc` file. Data is encrypted with your passphrase before upload. Records merge per item (newest wins, deletions respected). |

## Run it

```bash
npm install
npx expo start          # web preview works; Expo Go works for everything except auto-capture
npm test                # 93 engine/crypto/sync/parser/onboarding tests
npx tsc --noEmit && npx expo lint
```

The web preview uses `localStorage` in place of SQLite and SecureStore, so treat it as a demo only. Biometrics, screenshot blocking and SMS capture are native-only.

## Install the ready-made APK

Download the latest `dhan-v*.apk` from the repo's **Releases** page. On the phone, allow *Install unknown apps* for your browser or file manager, then open the APK. Every release is signed with the same release key, so new versions install as updates.

**About Play Protect.** In India, Google Play Protect blocks apps installed from a browser or file manager if they can read SMS or notifications ("App blocked to protect your device"). Auto spend capture needs both, so:
- **v1.0.1 and later release APKs ship with auto-capture off.** They install normally. Everything else works, and spends are added by hand or by CSV import.
- **To get auto-capture**, build with the `preview` profile (below) and install over USB/Wi-Fi with `adb install`, which Play Protect doesn't block. Alternatively, turn off *Play Store → Play Protect → Scan apps with Play Protect* while installing.
- `eas build -p android --profile preview-nocapture` reproduces the release APK. It sets `CAPTURE_SMS=false` and `CAPTURE_NOTIFICATIONS=false`, and the app hides the capture options it doesn't have.

## Build the Android APK (sideload)

Auto spend capture uses a custom native module (`modules/spend-capture`), so it needs a development build or an APK. Expo Go can't load it.

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview      # installable APK
# or a dev client for live reload:
npx eas-cli@latest build -p android --profile development
```

Install the APK on the phone, then open **Settings → Auto-track spends**:
1. Allow **SMS**. Debit/credit alerts from bank sender IDs are read; OTPs and promos are dropped before anything is stored.
2. Open **Notification access** and enable Dhan. It reads only GPay, PhonePe, Paytm, CRED, Amazon Pay, BHIM and similar apps, plus bank apps.
3. Optional: **Find spends from last 3 months** builds your history from SMS already on the phone.
4. Quick check: make a ₹1 UPI payment. It should appear in **Spend → Review**.

Building for the Play Store? Use `--profile playstore`. It sets `CAPTURE_SMS=false`, and the config plugin then strips the SMS permissions and receiver, because Google restricts SMS access. Notification capture and CSV import still work.

### On-device AI (how the "NPU" part works)

| Tier | What | Engine | Hardware |
|---|---|---|---|
| Rules | Regex parser for Indian bank and UPI formats (`src/engine/spendParse`) | JS | any |
| A | Category classifier, ~25 labels | LiteRT `CompiledModel` | Tries **NPU**, then GPU, then CPU. NPU means Qualcomm QNN on Snapdragon, MediaTek NeuroPilot on Dimensity, or Tensor. It falls back automatically and works on every Android 8+ phone. |
| B (optional) | Strict-JSON extraction for messages the rules can't read | **Gemini Nano** via ML Kit GenAI (AICore) if the phone has it, otherwise **Gemma** via LiteRT-LM (NPU, then GPU, then CPU) | Galaxy S25/S26-class phones usually report Nano as available |

Your own corrections always win: re-categorising a merchant saves a rule that is checked before any model.

**Not done for you:**
- **The classifier model isn't trained or bundled yet.** Until you add one, Tier A is skipped and the keyword dictionary does the categorising. To train it:
  ```bash
  cd scripts/train-classifier
  python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt
  python train.py
  cp out/dhan_classifier.tflite out/dhan_labels.txt ../../modules/spend-capture/android/src/main/assets/
  # optional: profile on a real Snapdragon NPU with Qualcomm AI Hub
  python profile_qai_hub.py "Samsung Galaxy S25 (Family)"
  ```
  The training data is synthetic (Indian merchants × SMS/UPI templates). Add your own examples to `data/labelled.csv` (`text,label`), and don't commit personal messages.
- **Gemma is not downloaded automatically.** Put the URL of a `.litertlm` Gemma build (for example from the `litert-community` Hugging Face org, or one you host) in Settings → Auto-track → *Gemma model URL*. It downloads once, over Wi-Fi only. Gated Hugging Face models need you to accept the licence and host the file yourself.
- **Device testing is still needed.** The module compiles against LiteRT 2.2.0, ML Kit GenAI Prompt 1.0.0-beta4 and LiteRT-LM 0.16.1, but none of it has run on a phone yet. These versions are pinned because newer LiteRT / LiteRT-LM builds need Kotlin 2.3–2.4, while Expo SDK 58 compiles with Kotlin 2.2. The Qualcomm/MediaTek NPU runtime libraries come from LiteRT's NPU packages / Play feature delivery. If the NPU doesn't bind, the classifier quietly falls back to GPU or CPU, and Settings shows which one is active.

## Cloud sync setup

Everything uploads as one file, `dhan-backup.enc` (AES-256-GCM, key from your passphrase via scrypt). Use the same passphrase on every device.

- **Nextcloud / ownCloud / any WebDAV.** Folder URL like `https://cloud.example.com/remote.php/dav/files/<user>/Dhan/` plus an **app password** (Nextcloud → Settings → Security).
- **Google Drive.**
  1. In Google Cloud Console, enable the Drive API and create an **Android** OAuth client (package `app.dhan.finance` + your signing SHA-1).
  2. Enable *custom URI scheme* in its advanced settings.
  3. Add the reversed client ID (`com.googleusercontent.apps.<id>`) to `scheme` in `app.json` as an array next to `dhan`, then rebuild.
  4. The scope is `drive.appdata`, a hidden folder only Dhan can read.
- **OneDrive.**
  1. In Azure, go to App registrations → *Personal Microsoft accounts* → Mobile/desktop platform with redirect `dhan://auth`.
  2. Grant the API permission `Files.ReadWrite.AppFolder`.
  3. Data goes to `Apps/Dhan`.

Paste the client ID in **Settings → Cloud sync**. OAuth sign-in works in the installed app, not the web preview.

Not synced: vault **photos** (they stay on the phone), and the vault itself when two phones have *different* vault PINs/keys. The first phone's vault is adopted on a phone that has none.

## Project layout

```
src/app/            routes (expo-router): tabs, onboarding, lock, vault, settings, tools/[calc], goals, learn…
src/engine/         pure TS, unit-tested: sip, loan, xirr, chit, goldScheme, smallSavings (PPF/SSY/EPF/NPS/FD/RD),
                    tax (FY26-27), allocation, budget, state, health, advisor, spendParse/, csv, rates
src/crypto/         AES-GCM + scrypt envelope (vault, backup)
src/sync/           merge (LWW + tombstones), providers (WebDAV/Drive/OneDrive), engine
src/features/       forms, calculators, onboarding model + steps, vault templates, lessons
src/services/       capture pipeline, classifier, vault session, app lock, reminders, recurring, snapshots
src/ui/             theme, motion, primitives, inputs, charts (validated colour-blind-safe palette), PIN pad
modules/spend-capture/  Kotlin Expo module: SMS receiver, notification listener, native queue, LiteRT + Gemini Nano + LiteRT-LM
scripts/train-classifier/  Python: train + export the .tflite classifier, optional Qualcomm AI Hub profiling
```

## Keeping numbers current

Small-savings rates change every quarter. Defaults live in `src/engine/rates.ts` (as of 2026-10-01) and can be edited in the app under **Settings → Interest & return rates**. Tax slabs are FY 2026-27. Update `src/engine/tax.ts` after each Budget.

## Disclaimer

Dhan gives educational, rule-based guidance from the numbers you enter. It is not SEBI-registered investment advice and doesn't recommend specific funds or stocks.

## License

[MIT](LICENSE). Third-party models (Gemini Nano, Gemma) and libraries keep their own licences.
