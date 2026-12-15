# Kinetix

Kinetix is an Android app that watches how you move through the phone camera, flags **potentially unsafe movement**,
explains what it saw and why it matters, tells you how to adjust, and keeps a record so you can see change over time.

> **Kinetix is not a medical device. It does not diagnose, treat or predict injury.** It gives movement feedback only.

## What it does

- **Live camera monitoring.** A skeleton is drawn over the person while they move. Reps are counted and posture problems appear as they happen.
- **Plain explanations.** Every finding says what happened, why it matters and how to fix it. Joints to adjust glow red on a figure.
- **Spoken coaching, for serious problems only.** A short, friendly voice line plays for a warning or high-severity finding. Minor notes stay silent, and two voices never overlap.
- **Saved records.** Every session is stored on the phone, works offline, and can be reviewed, compared and deleted.
- **History and insights.** Totals, a trend chart, and a short written insight about your sessions.
- **How-to videos.** Every module has a tutorial player with slow motion, and GymGuard has one for each exercise.
- **Video upload.** Analyse a recorded clip instead of the live camera.

## Modules

Home shows six modules. GymGuard opens to five exercises.

| Module | Who it is for | Camera view | What it checks |
|---|---|---|---|
| **GymGuard** | Gym-goers | | five exercises, below |
| Squat | | front, 45 degrees | trunk lean, depth (too shallow and very deep), rep consistency |
| Bicep Curl | | side | elbow drift, body swing, partial rep |
| Push-up | | side | hips sagging, hips too high, shallow rep |
| Shoulder Press | | front | uneven arms, side lean, wrist position, partial lockout |
| Lunge | | side | trunk lean, lunge depth |
| **BabyLift** | Parents | side | trunk lean, lifting transition, child held away from the body |
| **CareLift** (Preview) | Caregivers | side, caregiver only | trunk lean, stance, movement transition |
| **CrutchWise** | Rehab on crutches | front | step timing, gait symmetry, trunk alignment |
| **DeskStrain** | Desk workers | side | forward head, neck inclination, shoulder alignment, time held still |
| **SpinSafe** | Industrial work | side | trunk lean, repeated bending, lifting transition |

All checks are **rule-based**. Thresholds live in each module (the squat's are in `src/modules/kinetix/thresholds.ts`).

## How it works

```
Camera or video file
   -> MediaPipe Pose Landmarker (33 body points, runs on the phone, bundled with the app)
   -> Engine: smoothing, joint angles, rep counter, holds        (src/engine)
   -> Module rules: findings with severity info / warning / high  (src/modules)
   -> Screen: skeleton, live message, red joints, spoken line     (src/ui)
   -> Session saved on the phone (IndexedDB)                      (src/data)
   -> History: totals, chart, insight
```

- **Live findings.** Posture faults (for example leaning too far forward) appear while you move, after a short debounce. Rep-level checks (such as depth) appear when the rep ends. Comparisons across reps (such as uneven reps) appear when the session stops.
- **Voice.** The first high finding, else the first warning, is spoken. Each check can speak at most once every 7 seconds, and there is a 3 second pause between lines. The voice is a pre-recorded clip (`public/voice/`), with the phone's own voice as a fallback.
- **Insight.** Written by rules on the phone. If a Gemini key is configured and the phone is online, Gemini rewrites it from **counts and averages only**. If anything fails, the rule-based text is shown.
- **Contract.** All modules, the engine and the screens share the types in `src/contracts/index.ts`. Do not change them without agreement.

## Privacy

- Pose detection runs on the phone. **Video and images are never stored or uploaded.**
- Sessions are stored on the phone only, unless the optional backend is configured.
- If a Gemini key is built into the app, the History insight sends **summary numbers** (session count, reps, deviations, most common issue titles). No video, images or body landmarks.
- Spoken lines are pre-generated audio files. The app makes no voice calls while running.

## Try it

**Fastest: install the prebuilt app.** The APK is `release/kinetix.apk` (about 25 MB, debug build).

- **Over a cable:** turn on USB debugging on the phone, then
  `~/Library/Android/sdk/platform-tools/adb install -r release/kinetix.apk`
- **Without a cable:** put the file in Google Drive, open it on the phone and allow "Install unknown apps".

Allow the camera when asked. Everything except the History insight works with no network.

## Run from source

Needs **Node 22.12 or newer**.

```
npm install
npm run dev
```

Open the address printed as **Network** on a phone on the same Wi-Fi, or `https://localhost:5173/` on the computer.
The dev server uses a self-signed certificate (the camera needs HTTPS), so accept the browser warning once.
`npm run build` makes the production build and type-checks it.

## Build the Android app

Needs Android Studio 2025.2.1 or newer with the Android SDK, and **JDK 21** with `JAVA_HOME` pointing to it.

```
npm run build
npx cap sync android
```

Then in Android Studio (`npm run android` opens it): **Build > Generate App Bundles or APKs > Generate APKs**.
The file is `android/app/build/outputs/apk/debug/app-debug.apk`. App id: `com.kinetix.app`.

Command line alternative: `cd android && ./gradlew assembleDebug`.

## Configuration

Create `.env` in the project root (it is ignored by Git). Everything is optional; with no `.env` the app is fully offline.

| Variable | Purpose |
|---|---|
| `VITE_GEMINI_KEY` | Lets Gemini write the History insight. |
| `VITE_GEMINI_MODEL` | Model name. Defaults to `gemini-3.5-flash-lite`, then falls back to `gemini-2.5-flash`. |
| `VITE_API_URL` | HTTPS address of the optional backend (record sync, rewording). |

**Anything in `.env` is built into the app and can be read from the APK.** Use a throwaway Gemini key and delete it after the event. Never commit `.env`.

## Voice lines

The 22 spoken lines are in `src/ui/lines.json`, and their audio in `public/voice/<checkId>.mp3`. To regenerate them with ElevenLabs:

```
export ELEVENLABS_API_KEY=...        # PowerShell: $env:ELEVENLABS_API_KEY="..."
node scripts/make-voice.mjs
```

The key needs Text to Speech access and Voices (read). It is read from the environment only. The free plan is non-commercial and requires "elevenlabs.io" in the title of anything published with the audio.

## Optional backend

A small FastAPI service in `backend/`: record sync, wording and voice endpoints. **The app does not need it** and it is not deployed by default.

```
cd backend
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env                 # put the keys here
uvicorn app:app --host 0.0.0.0 --port 8000
```

| Endpoint | Purpose |
|---|---|
| `GET /health` | Is the server up |
| `POST /sessions` | Save a record |
| `GET /sessions` | Read records (needs the `X-Admin-Token` header) |
| `POST /reword` | Reword the what / why / fix text of findings |
| `POST /speak` | Return speech audio |

Limits: no user accounts (anyone with the URL can post, within a rate limit), the rewording filter cannot catch every change of meaning, and a session saved offline is not uploaded later. The installed app needs an `https://` backend address.

## Squat model

`Kinetix_training.ipynb` trains a Random Forest and a Gradient Boosting classifier with scikit-learn on squat features
(setup in `START_HERE_M4.md`). The result is in `ml/report.md`:

- 50 reps from **3 people**, scored leave-one-person-out. This is a small pilot, **not an accuracy claim**.
- The Random Forest scored a higher macro F1 than the rules, but also flagged more good squats as bad, so under the team's own rule **the model is switched off** (`USE_ML = false`) and the rules decide.
- Knee alignment (knees moving inward) is **switched off**: good and knees-in squats measured the same at this camera angle.

## Testing

| What | How |
|---|---|
| Type check and build | `npm run build` |
| Saving and backend client | in the browser console after `npm run dev`: `(await import('/src/data/sessionStore.test.ts')).runStoreTests()` and `(await import('/src/data/api.test.ts')).runApiTests()` |
| Backend | `pip install pytest`, then `python -m pytest` in `backend/` |
| Whole app | Open every module, start, stop and check the result and History. |

Checked automatically with a simulated camera: all ten movement screens start, save a session and show a result, saved records survive a reload, and a recorded wrong-squat clip is flagged live with the voice clip played.
**Not yet checked on a real Android phone:** camera permission, speed, the voice through the speaker, airplane mode, and the Gemini insight with a real key. Only the squat has been checked against a real recording; the other movement rules have not been validated on people.

## Project layout

| Folder | What is in it | Owner |
|---|---|---|
| `src/contracts` | Shared types (frozen) | all |
| `src/engine` | Pose tracking, angles, smoothing, rep counting | Member 1 |
| `src/modules` | One folder per movement, with its rules | Members 1 and 4 |
| `src/ui` | Screens, figure, tutorial player, voice, insights | Member 2 |
| `src/data` | Session store and backend client | Member 3 |
| `src/ml` | Exported squat model (off) | Member 4 |
| `android` | Capacitor Android project | Member 2 |
| `public` | Pose model, MediaPipe files, voice clips, tutorial videos | all |
| `backend` | Optional FastAPI service | Member 3 |
| `ml`, `Kinetix_training.ipynb` | Training and report | Member 4 |
| `docs` | Slides, demo script, checklist | Member 3 |
| `scripts` | Voice generation | Member 2 |
| `release` | Prebuilt `kinetix.apk` | Member 2 |

## Known limits

- Movement checks are simple rules from joint angles in one camera view. They can miss problems and can flag fine movement.
- The camera must see the whole body, from head to feet, in good light. Follow each module's setup tips.
- "Going very deep" flags a knee angle below 70 degrees, which includes deep squats that some people do deliberately.
- CareLift needs a clear view of the caregiver alone (use a pillow or dummy as the patient) and is a **Preview**.
- Two people overlapping in view confuse pose tracking.

## Credits and licences

- Pose detection: [MediaPipe](https://ai.google.dev/edge/mediapipe) Pose Landmarker (lite).
- Voice lines: generated with ElevenLabs (free plan: credit "elevenlabs.io" when publishing).
- Insight wording (optional): Google Gemini API.
- Tutorial videos in `public/tutorials` are third-party clips included for the demo. **Check their licences before publishing the project.**

## Team

Pavan Kumar (Member 2, app and Android), Jayadharshini (Member 1, engine and modules), Member 3 (data, backend, docs), Member 4 (squat, exercises, model).
