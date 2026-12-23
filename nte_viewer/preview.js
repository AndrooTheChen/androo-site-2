// An original articulated studio prop. All parts, expressions and clips are
// generated here, independently of the character importer.
import {
  AnimationClip,
  Bone,
  CapsuleGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  NumberKeyframeTrack,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function preview() {
  const root = new Group();
  const paint = (color, metalness = 0.08, roughness = 0.34) =>
    new MeshStandardMaterial({ color, metalness, roughness });
  const shell = paint(0xf7faf4),
    teal = paint(0x51d8b5),
    deep = paint(0x127166);
  const joint = paint(0x233437, 0.53),
    rubber = paint(0x24383a),
    orange = paint(0xff9147);
  const glass = paint(0x091823, 0.38, 0.19),
    chrome = paint(0x92adac, 0.8, 0.24);
  const led = paint(0x7bffdd);
  led.emissive.set(0x49fcdc);
  led.emissiveIntensity = 1.1;
  const cheek = paint(0xff957b);
  cheek.emissive.set(0xff7855);
  cheek.emissiveIntensity = 0.6;
  function at(parent, object, x, y, z) {
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  }
  function bone(parent, name, x, y, z) {
    const part = at(parent, new Bone(), x, y, z);
    part.name = name;
    return part;
  }
  const mesh = (p, geo, m, x, y, z) => at(p, new Mesh(geo, m), x, y, z);
  const box = (p, m, x, y, z, w, h, d, r) =>
    mesh(p, new RoundedBoxGeometry(w, h, d, r > 0.3 ? 6 : r > 0.09 ? 3 : 1, r), m, x, y, z);
  function ball(p, m, x, y, z, w, h = w, d = w) {
    const obj = mesh(p, new SphereGeometry(1, 24, 16), m, x, y, z);
    obj.scale.set(w, h, d);
    return obj;
  }
  const ring = (p, m, x, y, z, r, t) => mesh(p, new TorusGeometry(r, t, 12, 64), m, x, y, z);
  const disc = (p, m, x, y, z, r, h) => mesh(p, new CylinderGeometry(r, r, h, 36), m, x, y, z);
  const tube = (p, m, points, r) =>
    mesh(
      p,
      new TubeGeometry(
        new CatmullRomCurve3(points.map(([x, y, z]) => root.position.clone().set(x, y, z))),
        32,
        r,
        10,
      ),
      m,
      0,
      0,
      0,
    );

  const base = bone(root, 'Base', 0, 0, 0);
  const body = bone(base, 'Chest', 0, 1.03, 0);
  const head = bone(body, 'Head', 0, 0.955, 0);
  box(head, shell, 0, 0, 0, 1.82, 1.39, 1.35, 0.625);
  box(head, joint, 0, -0.016, 0.34, 1.646, 1.126, 0.87, 0.434);
  box(head, glass, 0, -0.016, 0.391, 1.587, 1.067, 0.83, 0.415);
  const stem = bone(head, 'Stem', 0, 0.67, -0.04);
  tube(
    stem,
    deep,
    [
      [0, 0, 0],
      [0.04, 0.14, 0],
      [0.09, 0.24, -0.015],
    ],
    0.028,
  );
  ball(stem, teal, 0.214, 0.268, 0, 0.217, 0.092, 0.095).rotation.z = 0.54;
  ball(stem, deep, -0.05, 0.24, 0, 0.155, 0.072, 0.085).rotation.z = -0.46;
  disc(head, joint, 0, 0.69, -0.04, 0.12, 0.035);
  for (const side of [-1, 1]) {
    const ear = bone(head, 'Ear' + (side > 0 ? 'R' : 'L'), 0.58 * side, 0.48, -0.06);
    ear.rotation.z = -side * 0.35;
    box(ear, shell, 0, 0.03, 0, 0.43, 0.61, 0.365, 0.16);
    box(ear, teal, 0, 0.1, 0.096, 0.285, 0.385, 0.23, 0.11);
    for (const [offset, r, h, mat] of [
      [0.87, 0.356, 0.15, rubber],
      [0.966, 0.325, 0.128, teal],
      [1.04, 0.244, 0.042, deep],
      [1.07, 0.207, 0.046, shell],
    ]) {
      disc(head, mat, offset * side, -0.055, 0, r, h).rotation.z = Math.PI / 2;
    }
    for (const a of [-0.7, 0.7])
      box(head, deep, side * 1.094, -0.055, 0, 0.014, 0.178, 0.051, 0.007).rotation.x = a;
    for (let k = 0; k < 3; k++)
      box(head, joint, side * (0.43 + k * 0.08), 0.35, -0.48, 0.04, 0.166, 0.12, 0.02).rotation.x = -0.35;
    for (let k = 0; k < 3; k++) {
      const x = side * (0.41 + k * 0.054);
      box(head, cheek, x, -0.162, 0.805 - k * k * 0.004, 0.026, 0.077, 0.024, 0.012).rotation.z = -0.32;
    }

    // A pair of vertex morphs gives the same slider path as imported blend shapes.
    const eye = mesh(head, new CapsuleGeometry(0.059, 0.135, 8, 24), led, side * 0.289, 0.032, 0.802);
    const positions = eye.geometry.attributes.position;
    eye.geometry.morphAttributes.position = ['Smile', 'Blink'].map((name, i) => {
      const morph = positions.clone();
      morph.name = name;
      for (let j = 0; j < morph.count; j++) {
        const y = positions.getY(j);
        morph.setXYZ(
          j,
          y,
          -positions.getX(j) * 0.53 + (i === 0 ? 0.048 - 5.4 * y * y : 0),
          positions.getZ(j) * 0.58,
        );
      }
      return morph;
    });
    eye.updateMorphTargets();

    // Shoulder pivots, insulated cuffs, mitts, boot soles and hip joints.
    const arm = bone(body, side > 0 ? 'WaveArm' : 'LeftArm', side * 0.455, 0.161, 0);
    arm.rotation.z = side * 0.31;
    ball(arm, joint, 0, 0, 0, 0.161);
    box(arm, shell, 0, -0.199, 0, 0.36, 0.462, 0.42, 0.175);
    disc(arm, deep, 0, -0.33, 0, 0.184, 0.074);
    disc(arm, teal, 0, -0.389, 0, 0.191, 0.064);
    ball(arm, rubber, 0, -0.51, 0, 0.156, 0.153, 0.175);
    ball(arm, rubber, -side * 0.109, -0.494, 0.118, 0.077, 0.094, 0.082);
    disc(arm, orange, side * 0.182, -0.148, 0, 0.063, 0.018).rotation.z = Math.PI / 2;
    const leg = bone(base, side > 0 ? 'RightLeg' : 'LeftLeg', side * 0.262, 0.54, 0);
    leg.rotation.y = side * 0.12;
    disc(leg, joint, 0, -0.08, 0, 0.167, 0.285);
    disc(leg, chrome, 0, -0.16, 0, 0.174, 0.08);
    box(leg, rubber, 0, -0.453, 0.037, 0.48, 0.145, 0.665, 0.07);
    box(leg, shell, 0, -0.333, 0.047, 0.497, 0.346, 0.677, 0.167);
    box(leg, teal, 0, -0.222, -0.02, 0.445, 0.135, 0.478, 0.067);
    box(leg, deep, 0, -0.31, 0.385, 0.185, 0.038, 0.018, 0.009);
  }
  tube(
    head,
    led,
    [
      [-0.1, -0.128, 0.808],
      [0, -0.177, 0.808],
      [0.1, -0.128, 0.808],
    ],
    0.019,
  );
  for (const x of [-0.1, 0.1]) ball(head, led, x, -0.128, 0.808, 0.019);
  box(body, joint, 0, -0.372, 0, 0.795, 0.359, 0.619, 0.175);
  box(body, shell, 0, -0.051, 0, 0.971, 0.859, 0.741, 0.33);
  box(body, teal, 0, -0.021, -0.347, 0.71, 0.715, 0.35, 0.141);
  for (let i = -1; i <= 1; i++) box(body, deep, 0, i * 0.1, -0.522, 0.39, 0.058, 0.027, 0.013);
  const jacket = at(body, new Group(), 0, 0, 0);
  jacket.name = 'Outfit_Field';
  box(jacket, teal, 0, -0.042, 0, 1.006, 0.736, 0.795, 0.27);
  box(jacket, deep, 0, -0.09, 0.399, 0.036, 0.54, 0.016, 0.008);
  box(jacket, orange, 0.01, 0.026, 0.435, 0.082, 0.175, 0.053, 0.02).rotation.z = -0.21;
  for (const s of [-1, 1]) {
    box(jacket, deep, s * 0.271, -0.147, 0.379, 0.23, 0.19, 0.068, 0.034);
    box(jacket, teal, s * 0.271, -0.104, 0.412, 0.235, 0.092, 0.036, 0.017);
    ball(jacket, shell, s * 0.271, -0.105, 0.433, 0.018);
  }
  const alternate = at(body, new Group(), 0, 0, 0);
  alternate.name = 'Outfit_Orbit';
  ring(alternate, orange, 0, 0.268, 0, 0.444, 0.114).rotation.x = Math.PI / 2;
  box(alternate, joint, 0, -0.031, 0.369, 0.4, 0.26, 0.11, 0.052);
  for (let i = -1; i <= 1; i++)
    box(alternate, i === 1 ? orange : led, i * 0.094, -0.031, 0.429, 0.048, 0.103, 0.012, 0.005);
  disc(body, joint, 0, 0.352, 0, 0.365, 0.172);
  ring(body, deep, 0, 0.294, 0, 0.426, 0.088).rotation.x = Math.PI / 2;

  const track = (path, seconds, values) =>
    new NumberKeyframeTrack(
      path,
      values.map((_, i) => (i * seconds) / (values.length - 1)),
      values,
    );
  const clips = [
    new AnimationClip('Idle', 4, [
      track('Chest.position[y]', 4, [1.03, 1.044, 1.065, 1.044, 1.03]),
      track('Head.rotation[z]', 4, [-0.06, -0.065, -0.01, 0.012, -0.06]),
      track('Stem.rotation[z]', 4, [0, 0.08, -0.08, 0.04, 0]),
    ]),
    new AnimationClip('Wave', 3, [
      track('WaveArm.rotation[z]', 3, [0.31, 0.64, 1.84, 2.46, 1.98, 2.46, 1.98, 2.46, 1.84, 0.64, 0.31]),
      track('Head.rotation[z]', 3, [0, 0.12, 0.09, 0.12, 0]),
    ]),
    new AnimationClip('Look around', 5, [
      track('Head.rotation[y]', 5, [0, 0.04, 0.62, 0.74, 0.51, 0, -0.55, -0.72, -0.54, -0.03, 0]),
      track('Head.rotation[x]', 5, [0, -0.16, 0.04, -0.09, 0]),
    ]),
    new AnimationClip('Turntable', 8, [track('Base.rotation[y]', 8, [0, Math.PI * 2])]),
  ];
  return { root, clips, name: 'Preview bot · No model loaded', preview: true };
}
