# Slide text

Remove anything that was not built.

## 1. Kinetix
Movement feedback from your phone camera.

## 2. Problem
People lifting, exercising or sitting at a desk often cannot see how they are moving.

## 3. What it does
Watches, flags potentially unsafe movement, explains it and saves a record.

## 4. Modules
Squat (KinetiX), Bicep Curl, Push-up, Shoulder Press, Lunge, BabyLift, DeskStrain, SpinSafe.
Preview: CareLift, CrutchWise. All modules tried on a phone.
All checks are rule-based. A squat model trained with scikit-learn (50 reps, 3 people) is switched off.

## 5. How it works
Camera, then pose detection on the phone, then per-module checks, then findings, then a record on the phone.

## 6. Privacy and offline
No video stored or uploaded. Records live on the phone. Airplane mode tested on a phone: saving and history work.

## 7. Optional backend
Record sync, plainer wording (Gemini), voice (ElevenLabs). The app does not depend on it.
Deployed: not yet.

## 8. Limits
Not a medical diagnosis tool. No injury prediction. The squat knee check is switched off. Results depend on camera angle, lighting and a clear view.

## 9. Demo and next steps
Live demo. Next: test with more people and improve the squat knee check.
