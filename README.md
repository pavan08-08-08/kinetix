# Kinetix

An Android app that watches movement through the phone camera, flags potentially unsafe movement,
explains it and saves a record. **It is not a medical diagnosis tool and does not predict injury.**

- Pose detection runs on the phone (MediaPipe, files bundled with the app). Video is never stored or uploaded.
- Records are saved on the phone (IndexedDB). The app is designed to work fully offline.
- An optional backend adds record sync, plainer wording (Gemini) and voice (ElevenLabs).

## Modules

| Module | Camera view | Checks | Status |
|---|---|---|---|
| GymGuard | front, 45 degrees | knee alignment, trunk inclination, squat depth, rep consistency, rep count | TO CONFIRM |
| BabyLift | side | trunk inclination, lifting transition, load proximity | TO CONFIRM |
| CareLift | side, caregiver only | trunk inclination, stance, movement transition | TO CONFIRM |
| CrutchWise | front | step timing, gait symmetry, trunk alignment | TO CONFIRM |
| DeskStrain | side | forward head, neck inclination, shoulder alignment, static duration | TO CONFIRM |
| SpinSafe | side | trunk inclination, repeated bending, lifting transition | TO CONFIRM |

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

Needs Android Studio 2025.2.1 or newer with the Android SDK (it includes JDK 21).

```
npm run build
npx cap sync android
cd android
.\gradlew assembleDebug
```

The APK is at `android\app\build\outputs\apk\debug\app-debug.apk`.
The installed app needs an HTTPS backend URL; a plain `http://` address will not work.
