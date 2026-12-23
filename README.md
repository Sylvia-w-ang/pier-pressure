# Pier Pressure

A three-lane runner you play by stepping left and right in front of a webcam. Static site, no build step.

    python3 -m http.server 8000    # then open http://localhost:8000

Browsers only allow the camera on `https://` or `localhost`, so opening `index.html` as a file will not work.

- `js/game.js`: rules, screens, controls. Speeds are in `PACE`.
- `js/tracker.js`: webcam, pose model, calibration, lane choice.
- `js/world.js`: scene, obstacles, runner. `js/audio.js`: sounds and music.
- `vendor/`: three.js 0.170.0 (MIT) and MediaPipe Tasks Vision 0.10.21 with the Pose Landmarker Lite model (Apache 2.0).
