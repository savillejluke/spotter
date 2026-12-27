# Spotter notes

## Layout
- `js/engine.js`: pure logic, no DOM. `DEFAULT_MOVES` is Opie's 19 movements, `PLAN` is his five days in order with the sets for each (hamstring curl is 6 because it is 3 per leg). `classify` names the shape of a rep (`raw`), `scoreMoves` and `pickMove` turn shapes plus context into one of the day's movements. `features` (joint angles in 2D and 3D, hand path in the body frame), `RepCounter`, `classify`, `Lifter` (sets), `Tracker` (who is who between frames), `Identity` (names from clothing colors).
- `js/session.js`: people, sets, weights, commands. Saved in localStorage under `spotter.session.v1`.
- `js/sync.js`: publishes to every broker in `BROKERS` at once and listens on all of them. Topics `spotter/v1/<room>/state` (retained), `/live` (retained), `/cmd`, `/hello`. A BroadcastChannel carries the same messages between tabs of one browser.
- `js/zones.js`: weight readers. `StackReader` (which rows of a stack zone move), `stackWeight`, `SnapReader` and `snapClassify` (taught looks of a dumbbell stand).
- `js/faces.js`: face memory. Loads face-api, crops the head from the pose landmarks, runs detector, landmarks and the recognition net, matches against saved descriptors.
- `js/watch.js` camera page, `js/board.js` board page, `js/ui.js` shared UI, `js/pose.js` model loader.
- `vendor/`: MediaPipe tasks-vision 1.4.0 (npm), both pose models (Google storage), mqtt 5.18.0 (npm), qrcode-generator 1 (npm), @vladmandic/face-api 1.7.15 (npm, `face-api.esm.js` and three models in `vendor/face`). Comments were stripped with terser, nothing else changed.

## Rules
- No code comments. Reasons go here.
- No manual logging, ever. Nobody types or picks a weight, a rep count or a movement for a lift, on any page. Opie had every such screen deleted in v0.4 (Dec 16). A weight comes from a reader or the set shows `?`. Naming a person once, picking the day and teaching a zone its weights are setup and stay.
- Bump `VERSION` in `js/engine.js` on every release.
- Colors and look follow Opie's app design rules.

## Why things are the way they are
- A plate zone is not handed out by who stands near it. The machine's current loading goes to whoever does a movement marked `eq: 'plates'`, at every rep, because the lifter sits in the machine and usually hides nothing but is never near the plates with their hands when the set starts.
- The overlay canvas is capped at 1920 on its long side. At 4K it would clear and redraw 8 million pixels a frame.
- Rep counters run on eight signals per joint family (left and right, 2D image angle and 3D world angle) because a curl seen from the front barely changes the 3D elbow angle MediaPipe reports, and a squat seen from the front barely changes the 2D knee angle.
- One signal leads per joint (`Lifter.lead`). Without that, two signals locked to opposite phases counted every pull-up twice.
- A different joint has to produce two reps before it replaces the current set. One stray rep used to wipe out a real set, and once made a live count go backwards from 4 to 2.
- When legs take over a set, arm reps from the same seconds are thrown away. Arms holding a bar read as noisy elbow reps during squats.
- Press versus pull is decided by whether the wrist moves along the torso line or away from it.
- `ohp` versus `pulldown` is decided only by which end of the motion the rep started from. This is the weakest rule.
- An anonymous lifter is upgraded to a roster name as soon as their clothing colors match one description that nobody else matches.
- A timer closes open sets when frames stop arriving, so a frozen camera cannot leave a set open forever.

- The weight stack is read from motion, not from the numbers on the plates. The plates that rise are the selected ones, so the lowest row that moves marks the pin. Printed numbers are too small to read from across a room at 1080p.
- The stack band has to start in the top quarter of the box and may not contain a gap of six still rows. Video noise lower down used to be picked as the pin and gave 110 where the truth was 80.
- A stack reading is locked until the stack has been still for three seconds. Without the lock it flipped between 80 and 90 inside one set.
- A reading above 93% of the box is refused, because the whole box changing is what a bump of the camera or a person walking past looks like.
- Adjustable dumbbells are read from the stand, not from the hand. Every setting leaves a different set of plates behind. The stand is compared with looks taught once per weight (24x24 gray, brightness and contrast removed, best match 0.8 or more and 0.03 ahead of the next label).
- A stand reading goes to the person whose wrist was last near the box within eight seconds, or to the only person in view. A reading from the second camera waits and goes to the next person who starts a set (stack 30 s, stand 180 s).
- Faces go through a real face detector before the recognition net. Pose landmarks alone handed it chests and elbows when the face was hidden, and those crops all matched each other.
- A face match needs a mean distance under 0.5 to a person's three closest saved looks and 0.06 ahead of the next person. On the test clips the same person scored 0.33 to 0.46 across clips and different people 0.59 or more.
- A face is saved for a person when the user names or corrects that track, or after three looks that agree with each other on a person with no face yet. Later looks are added only if they already match.
- Three looks that do not match the bound person's saved face unbind the track and bar it from that person. This is for two people in the same clothes.
- Clothing colors are forgotten each day (`sigDay`). Faces are kept.
- Face descriptors live in localStorage with the session and are left out of `statePayload`, so they never reach a broker.
- The camera asks for 1920x1080 so a face across the room is more than a dozen pixels wide.

- Movement names come from `Workout_Plan_v21.pdf` with the notes in brackets left off.
- A rep is first given a shape name (`curl`, `pulldown`, `row`, `legext` and so on). Each plan movement lists the shapes it can show up as, most likely first. A rep whose shape fits none of the day's movements is thrown away, which also drops most non-exercise motion.
- The set's movement is scored again on every rep and at the end from all its reps: shape fit, then grip width (wrists more than 1.5 shoulder widths apart is wide), how far the wrists spread during the rep (a fly spreads by a shoulder width or more, a machine press does not), whether the hands go above the shoulders, plus 2 for the equipment that was read, plus 1.5 for the next movement in the plan and minus 0.75 for one already finished.
- Cable curl and triceps pushdown are the same arm path to a camera. The first rep's direction does not settle it either, because reaching up for the rope looks like the start of a curl. So for that pair the shape counts for little and plan order decides.
- A cable fly can be counted on the elbow or the shoulder (`alt`), because the 2D elbow angle changes as the arms sweep forward.
- Calf raises use a new ankle angle (knee, ankle, toe) with an 18 degree threshold, and only count while the knees and hips are still and the hips are bent as on a leg press.
- Each person has their own day. It moves to the next day in the rotation the first time the page is opened on a new date, if that person logged a set on their last day.
- GitHub Pages lets a browser keep every file for 10 minutes. After v0.3 went up his phone still showed v0.2. `tools/stamp.mjs` puts `?v=<version>` on the scripts and the stylesheet and writes an import map so the modules they import get it too. The HTML page itself can still be up to 10 minutes old.
- The board's People tab shows today's sets only. The Feed keeps everything.

## Verified (Dec 16, headless Chromium, software rendering)
- Weight stack on a real clip (triceps pushdown, static camera, `test/stack.mjs` and `test/zone-e2e.mjs`): the moving part read 61% to 66% of the box on every pass, the page gave the lifter 80 lb and held it for 10 reps. The true pin position in that clip is not known, only that the reading matches where the plates split in the picture.
- Weight stack on drawn frames (`test/zones.mjs`): 67 of 70 plate settings right across stacks of 10 to 20 plates. The three misses were the second heaviest setting, which is refused, not misread. A still stack gives no reading.
- Dumbbell stand through the real page (`test/stand-e2e.mjs`): box drawn by dragging, three looks taught with the buttons, then the lifter's weight followed the stand 30, docked, 50 on every loop. The stand was drawn onto a real gym clip, it was not a real stand.
- Second camera (`test/aux-e2e.mjs`): two browser profiles through a local broker. The second camera read 75 lb from the stack clip with two saved lifts and the main camera gave it to the lifter at their first rep.
- Faces (`test/faces.mjs`, 23 clips): 13 clips gave four or more faces at 12 to 51 pixels between the eyes. Same person across clips 0.33, 0.34, 0.35, 0.46. Closest pair of different people 0.59.
- Faces through the real page (`test/face-e2e.mjs`): named once, 4 looks saved. After a reload with clothing memory cleared, a different clip of the same man came up under his name. A different man came up as Lifter 1.

## Verified on Opie's S24 Ultra (Dec 15, Chrome, through OffHand)
- GitHub Pages serves v0.2 at `https://savillejluke.github.io/spotter/`.
- The camera page loads and the status dot reads Online, so at least one of the three public brokers is reachable from his phone.
- Start camera brings up Chrome's camera permission box. That box does not accept automated taps, so the camera, GPU frame rate and face speed on the phone are still untested.

## Bug fixes
- Dec 16: a reader weight back-filled the last set with no weight however old that set was, so a stack reading on the next machine would have landed on a leg press set. Root cause: the back-fill was written for typed weights and had no time limit. Now only sets that ended under 10 seconds ago.
- Dec 27: the stack reader locked the first stable reading of a lift. On the pushdown clip one run in four under load locked 50 lb instead of 80, and a version that waited 2.5 seconds locked 90 in two runs of three. Root cause: early frames see only part of the travel and late frames see the lifter move through the box, and whichever came first won. Now every stable reading in a lift votes, the lock follows the leading group once it is 5 votes ahead, and the votes clear after 3 seconds of stillness. Five loaded runs of five read 80 after the change.
- Dec 27: a second camera sent its plate reading only when it changed, so a main camera that joined later never got it. It now resends every 10 seconds.

## Verified (Dec 27, v0.5, plates and zoom, headless Chromium)
- `test/plates-e2e.mjs`: plates drawn onto a squat clip, box drawn and three loadings taught through the real page. The zone read 0, 180 and 360 lb within about 2 seconds of each change and the set logged as Leg press 360 × 18.
- `test/plates-aux-e2e.mjs`: a second camera read the same drawn plates and the main camera's lifter got 0, 180 and 360 lb, set logged as Leg press 360 × 10.
- The zone sheet shows the zoomed crop and its pixel size.
- Not verified: real plates on a real leg press, 4K on the phone (frame rate, heat, whether Chrome grants 3840 × 2160), the drop to 1080p, and how many pixels each weight gets from Opie's camera spot.

## Verified (Dec 16, v0.4, no manual logging)
- `test/nomanual.mjs`: the board has no input and no button besides People and Feed, set pills are plain text, the camera's person sheet has no weight or movement control, the set sheet only has Who and Delete, and `weight` without a reader source, `set` with reps, weight or movement, and `lock` are all refused by `Session.apply`.
- Commands from a board are no longer applied by the camera. The only remote command left is `reading` from a second camera.
- A reader weight only back-fills the last set if that set ended under 10 seconds ago. Before, a stack reading on the next machine would have filled in a leg press set that had no weight.

## Verified (Dec 16, plan)
- `test/plan.mjs` on 48 labeled clips with the right day chosen: 35 clips had a rep, 32 got the right movement. Without a day chosen it was 25 of 39. Covered: wide and close grip pulldown, row, pushdown, curl, machine shoulder press, lateral raise, fly (machine, not cable), incline press (barbell, not dumbbell), leg extension. Wide versus close grip was right on all 9 pulldown clips that had a rep.
- The three misses: a curl clip that starts mid rep was called a pushdown, a pushdown clip was called a cable curl, a leg extension clip was called leg press.
- Context rules in the same test: curl shape goes to dumbbell curl when the dumbbells are out, to cable curl when the stack moves, and to pushdown once both curls are done.
- `test/plan-e2e.mjs` in the real page on Arms day with the pushdown clip and a stack zone: chip showed Next: Cable curl 0/3, the set was logged at 80 lb and the board showed the Arms checklist. With no sets logged it was called Cable curl (plan order). With both curls already at 3 of 3 it was called Triceps pushdown.

## Not verified (plan)
- No test clips exist here for machine chest press, cable crunch, cable front raise, rear delt fly, overhead cable triceps extension, leg press, standing hamstring curl or calf raise. Their rules are written from geometry and have never seen a real rep.
- Day rotation across real dates.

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
- Any real weight stack or real adjustable dumbbell stand. Dim plates with no visible lines, a lifter standing between the camera and the stack, and plate-loaded machines are all unknown.
- The unbind rule for two people in the same clothes. No clip pair exercised it.
- More than one face in view at once, faces with a hat pulled low, and anyone who never faces the camera.
- Face memory speed on a phone. It took 250 ms a look on software rendering here.

## Next
- Barbells have no reader. The plate reader needs every loading taught once; counting plates from two taught loadings would cut that down.
- Reading the printed number on a dumbbell dial or a stack pin. Nothing reads digits yet; every reader works from position or overall look.
- A stack that is moving could settle curl versus pushdown. The engine called the pushdown clip a curl.
