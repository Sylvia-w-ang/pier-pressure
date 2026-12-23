# Pier Pressure

A three-lane runner you play by stepping left and right in front of a webcam. Reach the ferry at the end of the pier before you lose three lives; a bar at the top shows how far is left. Static site, no build step.

    python3 -m http.server 8000    # then open http://localhost:8000

Browsers only allow the camera on `https://` or `localhost`, so opening `index.html` as a file will not work.

- `js/game.js`: rules, screens, controls. Course length and speeds are in `PACE`.
- `js/tracker.js`: webcam, pose model, calibration, lane choice.
- `js/world.js`: scene, obstacles, runner. `js/audio.js`: sounds and music.

Within a run nothing is dealt twice: each obstacle and building is a new pairing of kind, colours and topping, no three rows in a row recur, and the music never replays a bar.

- `vendor/`: three.js 0.170.0 (MIT) and MediaPipe Tasks Vision 0.10.21 with the Pose Landmarker Lite model (Apache 2.0).
