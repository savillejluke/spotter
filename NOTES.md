# Spotter notes

## Layout
- `js/engine.js`: pure logic, no DOM. `features` (joint angles in 2D and 3D, hand path in the body frame), `RepCounter`, `classify`, `Lifter` (sets), `Tracker` (who is who between frames), `Identity` (names from clothing colors).
- `js/session.js`: people, sets, weights, commands. Saved in localStorage under `spotter.session.v1`.
- `js/sync.js`: publishes to every broker in `BROKERS` at once and listens on all of them. Topics `spotter/v1/<room>/state` (retained), `/live` (retained), `/cmd`, `/hello`. A BroadcastChannel carries the same messages between tabs of one browser.
- `js/watch.js` camera page, `js/board.js` board page, `js/ui.js` shared UI, `js/pose.js` model loader.
- `vendor/`: MediaPipe tasks-vision 1.4.0 (npm), both pose models (Google storage), mqtt 5.18.0 (npm), qrcode-generator 1 (npm). Comments were stripped with terser, nothing else changed.

## Rules
- No code comments. Reasons go here.
- Bump `VERSION` in `js/engine.js` on every release.
- Colors and look follow Opie's app design rules.

## Why things are the way they are
- Rep counters run on eight signals per joint family (left and right, 2D image angle and 3D world angle) because a curl seen from the front barely changes the 3D elbow angle MediaPipe reports, and a squat seen from the front barely changes the 2D knee angle.
- One signal leads per joint (`Lifter.lead`). Without that, two signals locked to opposite phases counted every pull-up twice.
- A different joint has to produce two reps before it replaces the current set. One stray rep used to wipe out a real set, and once made a live count go backwards from 4 to 2.
- When legs take over a set, arm reps from the same seconds are thrown away. Arms holding a bar read as noisy elbow reps during squats.
- Press versus pull is decided by whether the wrist moves along the torso line or away from it.
- `ohp` versus `pulldown` is decided only by which end of the motion the rep started from. This is the weakest rule.
- An anonymous lifter is upgraded to a roster name as soon as their clothing colors match one description that nobody else matches.
- A timer closes open sets when frames stop arriving, so a frozen camera cannot leave a set open forever.

## Verified (Dec 15, headless Chromium, CPU)
- Camera start through getUserMedia with Chromium's fake camera: 1280x720, 16 fps.
- 47 real gym clips from the Hugging Face dataset `34data/workout-vids`. 16 sets of two or more reps were logged and 14 had the right movement: curl, hammer curl, bench press, deadlift, lateral raise, pull-up (3 clips), push-up (3), overhead press (3), squat, dip, triceps pushdown. The misses were a dip clip logged as Romanian deadlift and a squat clip logged as bench press.
- Rep counts checked by hand against the angle trace: pull-up 3 of 3, shoulder press 4 of 4 twice, hammer curl 3 of 3, lateral raise 3 of 3. A push-up clip with two camera cuts logged 12 where the video shows about 14.
- Two lifters in one frame: both named from descriptions (`shirtless, black shorts` and `black tank top`), both counted.
- Sync through a local MQTT broker (aedes) between two separate browser profiles: live reps, finished sets, a late joiner getting the retained state, and a weight sent from the board landing on the right set.

## Not verified
- Any real phone. GPU mode, battery, heat and frame rate on the S24 Ultra are unknown.
- The three public brokers. This build machine cannot reach them.
- Incline press, lat pulldown, rows and leg extension. The clips were too short or were mislabeled in testing.
- More than two people, people crossing in front of each other, and two people in the same clothes.
- Reading the weight from the picture. v0.1 does not do it. Weight comes from the lifter's phone or a tap on the camera page.

## Next
- Weight from the camera: crop around the hands at the first rep and read the number with a small on-device text model. Needs a real frame from the gym view to tune.
- Opie's movement list and names go in `DEFAULT_MOVES` in `js/engine.js`.
