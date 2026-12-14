# Member 3 checklist (submission 15 December 2026)

## Push my branch (PowerShell, in the kinetix folder)
    git checkout -b m3-data
    git add .env.example README.md backend docs src/data
    git status
    git commit -m "M3: record store, optional backend, docs"
    git pull --rebase origin main
    npm install
    npm run build
    git push -u origin m3-data

## Waiting on the team (checked 14 December, about 19:10)
- Member 1: the engine and modules on main are still stubs; m1-engine adds only the model files
- Member 2: no screen calls `rewordFindings()` or `speak()` yet
- Member 4: GymGuard on main is still a stub

## Test in the browser console (npm run dev)
    (await import('/src/data/sessionStore.test.ts')).runStoreTests()
    (await import('/src/data/api.test.ts')).runApiTests()

## Then
- [ ] Airplane mode on the APK: save a session, force close, reopen, check history
- [ ] Deploy backend to an HTTPS host (only after the line above passes)
      Start command: `uvicorn app:app --host 0.0.0.0 --port $PORT`, folder `backend`
      Set the keys as environment variables on the host. Free hosts may erase the SQLite file on restart.
- [ ] Set VITE_API_URL, rebuild the APK, repeat the airplane mode test
- [ ] Fill every TO CONFIRM in README.md and docs/slides.md
- [ ] Record the backup demo video
