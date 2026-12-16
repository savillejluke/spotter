let fa = null;
let loading = null;
let chip = null;
let cctx = null;
let opts = null;
export const CHIP = 224;

export function loadFaces() {
  if (!loading) {
    loading = (async () => {
      const m = await import('../vendor/face-api.esm.js');
      try { await m.tf.setBackend('webgl'); await m.tf.ready(); } catch (e) { await m.tf.setBackend('cpu'); await m.tf.ready(); }
      const base = new URL('../vendor/face', import.meta.url).href;
      await Promise.all([m.nets.tinyFaceDetector.loadFromUri(base), m.nets.faceLandmark68TinyNet.loadFromUri(base), m.nets.faceRecognitionNet.loadFromUri(base)]);
      chip = document.createElement('canvas');
      chip.width = CHIP;
      chip.height = CHIP;
      cctx = chip.getContext('2d', { willReadFrequently: true });
      opts = new m.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 });
      try {
        await m.detectSingleFace(chip, opts).withFaceLandmarks(true).withFaceDescriptor();
        await m.computeFaceDescriptor(chip);
      } catch (e) {
        opts = new m.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 });
      }
      fa = m;
      return m.tf.getBackend();
    })();
  }
  return loading;
}

export function facesReady() { return !!fa; }

export function faceGeom(lm, W, H) {
  const le = lm[2], re = lm[5], n = lm[0], sl = lm[11], sr = lm[12];
  if (n[3] < 0.5 || le[3] < 0.5 || re[3] < 0.5) return null;
  const io = Math.hypot((le[0] - re[0]) * W, (le[1] - re[1]) * H);
  const sw = Math.hypot((sl[0] - sr[0]) * W, (sl[1] - sr[1]) * H);
  const size = Math.max(io * 5.5, sw * 0.75, 36);
  if (io < 6) return null;
  return { cx: n[0] * W, cy: n[1] * H, size, io };
}

export function drawChip(source, g) {
  const s = CHIP / g.size;
  cctx.setTransform(1, 0, 0, 1, 0, 0);
  cctx.fillStyle = '#000';
  cctx.fillRect(0, 0, CHIP, CHIP);
  cctx.imageSmoothingQuality = 'high';
  cctx.setTransform(s, 0, 0, s, CHIP / 2 - g.cx * s, CHIP / 2 - g.cy * s);
  cctx.drawImage(source, 0, 0);
  cctx.setTransform(1, 0, 0, 1, 0, 0);
  return chip;
}

export async function describe(source, g) {
  if (!fa) return null;
  const r = await fa.detectSingleFace(drawChip(source, g), opts).withFaceLandmarks(true).withFaceDescriptor();
  if (!r || !r.descriptor) return null;
  const b = r.detection.box;
  if (b.width < CHIP * 0.18 || r.detection.score < 0.5) return null;
  const bx = b.x + b.width / 2, by = b.y + b.height / 2;
  if (Math.abs(bx - CHIP / 2) > CHIP * 0.3 || Math.abs(by - CHIP / 2) > CHIP * 0.3) return null;
  return Array.from(r.descriptor, (v) => Math.round(v * 1000) / 1000);
}

export function faceDist(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
}

export const FACE_HIT = 0.5;
export const FACE_MARGIN = 0.06;
export const FACE_MAX = 12;

export function faceMatch(people, d) {
  const rank = [];
  for (const p of people) {
    if (!p.faces || !p.faces.length) continue;
    const ds = p.faces.map((f) => faceDist(f, d)).sort((a, b) => a - b);
    const top = ds.slice(0, Math.min(3, ds.length));
    rank.push({ p, d: top.reduce((a, b) => a + b, 0) / top.length, best: ds[0] });
  }
  rank.sort((a, b) => a.d - b.d);
  if (!rank.length) return { p: null, d: 9, known: false };
  const margin = rank.length > 1 ? rank[1].d - rank[0].d : 1;
  if (rank[0].d < FACE_HIT && margin > FACE_MARGIN) return { p: rank[0].p, d: rank[0].d, known: true };
  return { p: null, d: rank[0].d, near: rank[0].p, known: false };
}

export function enroll(person, d, force) {
  if (!person.faces) person.faces = [];
  const ds = person.faces.map((f) => faceDist(f, d));
  const near = ds.length ? Math.min(...ds) : 9;
  if (!force && ds.length && near > FACE_HIT) return false;
  if (ds.length && near < 0.22) return false;
  if (person.faces.length >= FACE_MAX) {
    let worst = 0, wv = 9;
    for (let i = 0; i < person.faces.length; i++) {
      let m = 9;
      for (let j = 0; j < person.faces.length; j++) if (i !== j) m = Math.min(m, faceDist(person.faces[i], person.faces[j]));
      if (m < wv) { wv = m; worst = i; }
    }
    person.faces.splice(worst, 1);
  }
  person.faces.push(d);
  return true;
}
