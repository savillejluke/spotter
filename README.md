# Spotter v0.2

Live gym set tracker. One phone is the camera. Everyone else opens a link.

- `watch.html` is the camera page. It finds each person, recognizes them, works out the movement, counts reps and reads the weight. Video stays on the device and is never saved or uploaded.
- `index.html` is the live board. It shows who is lifting right now and every finished set as weight x reps. It updates by itself on any phone or computer.
- `watch.html?aux=1&room=CODE` is the second camera. It only reads weights and sends the number to the main camera.

## Use it

1. Open `watch.html` on the phone that will film and tap Start camera. Prop it where it sees the whole lifter. Keep the page open and the screen on.
2. The first time someone shows up they are called Lifter 1. Tap them, type their name once while they face the camera. Their face is remembered on that phone and they are named automatically from then on.
3. Tap the dumbbell button to mark where the weight shows (see below).
4. Tap the share button and send the board link, or let people scan the QR code.

Tap a person on the camera page to rename them, fix who they are, set weight or lock a movement. Tap any set on the board to fix reps, weight or movement.

## Reading the weight

Weight stack: tap the dumbbell button, Add a weight stack, and drag a box from the top plate to the bottom plate. When someone lifts, the plates that move are the selected ones, so the height of the moving part gives the weight. Enter the number of plates and what each weighs. To make it exact, do a few reps at a weight you know and save it. Two saved weights lock it in.

Adjustable dumbbells: Add a dumbbell stand and drag a box around the stand. What is left behind in the stand is different for every setting. Teach it once per weight: set the dumbbells, lift them out, step out of the box, save. Also save the docked look. After that, picking the dumbbells up reads the weight and gives it to the person whose hands were at the stand.

If the weights are not in the main camera's view, open the second camera link on another phone and aim it at the stack or the stand.

Anyone can still set or fix a weight by hand on the board or the camera page.

## How it works

Pose tracking is MediaPipe Pose Landmarker running in the browser. Reps come from joint angles. Faces are turned into 128 numbers by face-api (detector, landmarks, recognition net) and compared on the device. The numbers are stored only in that phone's browser storage and are never sent anywhere. Only small text messages leave the device: names, movement, weight, reps. They go through public MQTT brokers on a random board code.

No server, no API key, no build step. Any static HTTPS host works.

## Test

```
python3 -m http.server 8765
node test/zones.mjs
node test/stack.mjs clip.mp4 x y w h 5
node test/zone-e2e.mjs shot.png
node test/stand-e2e.mjs shot.png
node test/aux-e2e.mjs shot.png
node test/face-e2e.mjs shot.png
```
