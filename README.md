# Kinetix

An Android app that watches movement through the phone camera, flags potentially unsafe movement,
explains it and saves a record. **It is not a medical diagnosis tool and does not predict injury.**

- Pose detection runs on the phone (MediaPipe, files bundled with the app). Video is never stored or uploaded.
- Records are saved on the phone (IndexedDB). The app is designed to work fully offline.
- An optional backend adds record sync, plainer wording (Gemini) and voice (ElevenLabs).

## Modules

"Built" means the code is written. All modules have been tried on a phone. CareLift and CrutchWise remain previews.

| Module | Camera view | Checks | Status |
|---|---|---|---|
| KinetiX (squat) | front, 45 degrees | trunk inclination, squat depth, rep consistency, rep count | Built |
| Bicep Curl | side | elbow drift, body swing, partial rep | Built |
| Push-up | side | hips sagging, hips too high, shallow rep | Built |
| Shoulder Press | front | uneven arms, side lean, wrist position, partial lockout | Built |
| Lunge | side | trunk inclination, lunge depth | Built |
| BabyLift | side | trunk inclination, lifting transition, load proximity | Built |
| CareLift | side, caregiver only | trunk inclination, stance, movement transition | Preview |
| CrutchWise | front | step timing, gait symmetry, trunk alignment | Preview |
| DeskStrain | side | forward head, neck inclination, shoulder alignment, static duration | Built |
| SpinSafe | side | trunk inclination, repeated bending, lifting transition | Built |

All checks in the app are rule-based. A squat model was trained with scikit-learn on 50 reps from 3 people,
but it is switched off because it did not meet the team's false alert limit (see `ml/report.md`).
Knee alignment is switched off because good and knees-in squats measured the same at this camera angle.

## Setup (app)

Needs Node 22.

```
npm install
npm run dev
```

The dev server uses a self-signed HTTPS certificate, so the browser shows a warning the first time.
`npm run build` makes the production build.

To use the backend, copy `.env.example` to `.env`, set `VITE_API_URL`, then build again.
Leave it empty for offline only. Never put an API key in this file.

## Backend (optional)

Windows PowerShell, from the project root:

```
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn app:app --host 0.0.0.0 --port 8000
```

Put the keys in `backend/.env`. Tests: `pip install pytest`, then `python -m pytest`.

| Endpoint | Purpose |
|---|---|
| GET /health | Is the server up |
| POST /sessions | Save a record |
| GET /sessions | Read records (needs the `X-Admin-Token` header) |
| POST /reword | Reword what/why/fix only |
| POST /speak | Return speech audio |

Limits of the backend:

- It has no user accounts. Anyone who has the URL can post records or use rewording and voice, up to a rate limit.
- The rewording filter rejects new numbers, new medical words and much longer text. It cannot catch every change of meaning.
- A record saved while offline is not uploaded later.

## Build the APK

Needs Android Studio 2025.2.1 or newer with the Android SDK, and JDK 21 with `JAVA_HOME` pointing to it. Newer Android Studio versions bundle a newer Java that this Gradle version cannot run.

```
npm run build
npx cap sync android
cd android
.\gradlew assembleDebug
```

The APK is at `android\app\build\outputs\apk\debug\app-debug.apk`.
The installed app needs an HTTPS backend URL; a plain `http://` address will not work.
