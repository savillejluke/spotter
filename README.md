# Spotter v0.5

Live gym set tracker. One phone is the camera. Everyone else opens a link.

- `watch.html` is the camera page. It finds each person, recognizes them, works out the movement, counts reps and reads the weight. Video stays on the device and is never saved or uploaded.
- `index.html` is the live board. It shows who is lifting right now and every finished set as weight x reps. It updates by itself on any phone or computer.
- `watch.html?aux=1&room=CODE` is the second camera. It only reads weights and sends the number to the main camera.

## Use it

1. Open `watch.html` on the phone that will film and tap Start camera. Prop it where it sees the whole lifter. Keep the page open and the screen on.
2. The first time someone shows up they are called Lifter 1. Tap them, type their name once while they face the camera. Their face is remembered on that phone and they are named automatically from then on.
3. Tap the dumbbell button to mark where the weight shows (see below).
4. Tap the share button and send the board link, or let people scan the QR code.

Tap a person on the camera page to rename them or fix who they are. Nobody types a weight, a rep count or a movement anywhere. The board only shows what the camera saw.

## The workout plan

The five days and their movements are built in: Chest, Back, Shoulders, Arms, Legs. Pick today's workout on the start screen. After that it moves to the next day by itself each time someone trains, per person.

The plan does two jobs. The camera only chooses between that day's four or five movements, and the board shows each person's checklist for the day with sets done out of sets planned. When two movements look the same to a camera (cable curl and triceps pushdown, cable curl and dumbbell curl) it uses the order of the plan and which weight was read: a moving stack means a cable movement, dumbbells out of the stand means a dumbbell movement.

Someone on a different day: tap them on the camera page and pick their workout. Any switches the plan off.

## Reading the weight

Weight stack: tap the dumbbell button, Add a weight stack, and drag a box from the top plate to the bottom plate. When someone lifts, the plates that move are the selected ones, so the height of the moving part gives the weight. Enter the number of plates and what each weighs. To make it exact, do a few reps at a weight you know and save it. Two saved weights lock it in.

Adjustable dumbbells: Add a dumbbell stand and drag a box around the stand. What is left behind in the stand is different for every setting. Teach it once per weight: set the dumbbells, lift them out, step out of the box, save. Also save the docked look. After that, picking the dumbbells up reads the weight and gives it to the person whose hands were at the stand.

Leg press and other plate-loaded machines: Add a plate-loaded machine and drag a box around the plates. Teach it once per loading: load it, step out of the box, enter the total, save. Save the empty machine too. Whoever does a leg press or a calf raise on it gets the weight that is on it right then.

Zoom: the camera opens at 4K and every box is read from its own crop of that picture, so one phone can cover the lifters and the weights at once. Each zone's sheet shows the zoomed crop and how many pixels it has. If the phone can't hold 8 frames a second at 4K it drops to 1080p by itself.

If the weights are not in the main camera's view, open the second camera link on another phone and aim it at the stack, the stand or the plates.

A set whose weight no reader saw shows `?` on the board. There is no way to type one in.

## How it works

Pose tracking is MediaPipe Pose Landmarker running in the browser. Reps come from joint angles. Faces are turned into 128 numbers by face-api (detector, landmarks, recognition net) and compared on the device. The numbers are stored only in that phone's browser storage and are never sent anywhere. Only small text messages leave the device: names, movement, weight, reps. They go through public MQTT brokers on a random board code.

No server, no API key, no build step. Any static HTTPS host works.

## Test

```
python3 -m http.server 8765
node test/zones.mjs
node test/plan.mjs landmarks_dir -v
node test/plan-e2e.mjs shot.png
node test/stack.mjs clip.mp4 x y w h 5
node test/zone-e2e.mjs shot.png
node test/stand-e2e.mjs shot.png
node test/aux-e2e.mjs shot.png
node test/face-e2e.mjs shot.png
```
