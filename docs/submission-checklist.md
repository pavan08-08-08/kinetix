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

## Team status (checked 14 December, about 22:45)
- `main` has all ten modules and the `kinetix` rename.
- Member 4: KinetiX squat module done (knees-in check off, see ml/report.md)
- All modules tried on a phone; offline saving tested. Still to do: backup demo video.

## Test in the browser console (npm run dev)
    (await import('/src/data/sessionStore.test.ts')).runStoreTests()
    (await import('/src/data/api.test.ts')).runApiTests()

## Then
- [x] Airplane mode on the APK: save a session, force close, reopen, check history
- [ ] Deploy backend to an HTTPS host (only after the line above passes)
      Start command: `uvicorn app:app --host 0.0.0.0 --port $PORT`, folder `backend`
      Set the keys as environment variables on the host. Free hosts may erase the SQLite file on restart.
- [ ] Set VITE_API_URL, rebuild the APK, repeat the airplane mode test
- [x] Fill every TO CONFIRM in README.md and docs/slides.md
- [ ] Record the backup demo video
