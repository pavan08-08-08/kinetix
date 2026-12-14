# Kinetix: full app + KinetiX training (Member 4)

This folder = Member 1 engine + Member 2 UI + Member 3 data/backend + KinetiX + training notebook.
`npm run build` passes.

## A. Train the model (notebook)
    cd kinetix
    python3 -m venv .venv && source .venv/bin/activate
    pip install -r ml/requirements.txt
    jupyter notebook --no-browser          # open the printed localhost link in your Windows browser
Open Kinetix_training.ipynb.
1. Test: FAKE = True in the first cell -> Kernel > Restart & Run All -> two PASS lines. Set FAKE = False again.
2. Data, either or both:
   - squat videos in ml/videos/ named p1__good__1.mp4, p1__knees_in__1.mp4, p1__forward_lean__1.mp4 ...
   - app exports (see B) renamed the same way, in ml/clips/ as .json
   At least 2 people (4 better), every person all 3 labels, 10-20 reps per file, all reps in a file the same label.
3. FAKE = False -> Restart & Run All. Writes ml/report.md and src/ml/index.ts (straight into the app).
4. If report says useModel = True: set USE_ML = true in src/modules/kinetix/thresholds.ts, then npm run build.

## B. Run the app on your PC (live webcam or video file)
    npm ci
    npm run dev                            # open the https://localhost:5173 link in Chrome, accept the warning
KinetiX -> Start (webcam) or Use a video file -> Stop -> Export JSON.

## What goes where in git (one branch per owner)
- m4-gym: Kinetix_training.ipynb, START_HERE_M4.md, ml/, src/ml/, src/modules/kinetix/
- Never commit ml/videos/ or ml/clips/ (ml/.gitignore already blocks them).

## C. New exercise modules (Member 4): Bicep Curl, Push-up, Shoulder Press, Lunge
Rule-based (named thresholds at the top of each file, no trained model, no data needed).
They appear automatically on the Home screen.

| Module | Camera | Counts reps by | Form checks |
|---|---|---|---|
| Bicep Curl (src/modules/bicepcurl) | side | elbow angle | elbow_drift, body_swing, partial_rep |
| Push-up (src/modules/pushup) | side, phone on the floor | elbow angle (only when the body is horizontal) | hip_sag, hip_pike, shallow_rep |
| Shoulder Press (src/modules/shoulderpress) | front | wrist height above shoulders | uneven_arms, side_lean, wrist_position, partial_lockout |
| Lunge (src/modules/lunge) | side | knee angle | trunk_inclination, lunge_depth |

Shared engine for all four: src/modules/workouts/repAnalyzer.ts (side views lock onto the arm/leg the camera sees best).
Tested on synthetic poses only. Tune the thresholds with real people before the demo.

Shared files changed for these (tell the owners):
- Member 2: src/contracts/index.ts  (ModuleId gets 'bicepcurl' | 'pushup' | 'shoulderpress' | 'lunge')
- Member 1: src/modules/index.ts    (imports + registry)
- Member 3: backend/app.py          (allowed moduleId list)
