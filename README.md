# Spotter v0.1

Live gym set tracker. One device is the camera. Everyone else opens a link.

- `watch.html` is the camera page. It finds each person, names them, works out the movement and counts reps. Video stays on the device and is never saved or uploaded.
- `index.html` is the live board. It shows who is lifting right now and every finished set as weight x reps. It updates by itself on any phone or computer.

## Use it

1. Open `watch.html` on the phone that will film. Tap People and movements, add each person with a short description such as `black shirt, grey shorts`.
2. Tap Start camera and prop the phone where it sees the whole lifter. Keep the page open and the screen on.
3. Tap the share button and send the board link, or let people scan the QR code.
4. Lifters tap I am lifting on the board, pick their name and set the weight they are using. The weight sticks until they change it and is remembered per movement.

Tap a person on the camera page to rename them, fix who they are, set weight or lock a movement. Tap any set on the board to fix reps, weight or movement.

## How it works

Pose tracking is MediaPipe Pose Landmarker running in the browser. Reps come from joint angles. Only small text messages leave the device: names, movement, weight, reps. They go through public MQTT brokers on a random board code.

No server, no API key, no build step. Any static HTTPS host works.

## Test

```
python3 -m http.server 8765
node test/extract.mjs clips out
node test/replay.mjs out
```
