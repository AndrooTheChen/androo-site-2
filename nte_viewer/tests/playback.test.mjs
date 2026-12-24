import test from 'node:test';
import assert from 'node:assert/strict';
import { preview } from '../preview.js';
import { Subject } from '../subject.js';
import { collect, loadModel } from '../imports.js';
import { AnimationClip, NumberKeyframeTrack } from 'three';

test('the stage prop can be scrubbed in either direction and restored', () => {
  const model = new Subject(preview());
  const arm = model.root.getObjectByName('WaveArm');
  const rest = arm.rotation.z;
  model.select(1);
  model.sample(0.9);
  const high = arm.rotation.z;
  assert.ok(high > 2);
  model.sample(2.9);
  assert.ok(arm.rotation.z < 1);
  model.sample(0.9);
  assert.equal(arm.rotation.z, high);
  model.select(0);
  assert.equal(arm.rotation.z, rest);
  model.dispose();
});

test('facial overrides release back to held clip values and affect both eyes', () => {
  const source = preview();
  let index = 0;
  source.root.traverse((o) => {
    if (o.morphTargetInfluences) o.name = 'Eye' + index++;
  });
  source.clips = [
    new AnimationClip(
      'Hold',
      1,
      [0, 1].map(
        (i) => new NumberKeyframeTrack('Eye' + i + '.morphTargetInfluences[0]', [0, 1], [0.25, 0.25]),
      ),
    ),
  ];
  const model = new Subject(source);
  const smile = model.morphs.get('Smile');
  const eyes = () => smile.targets.map((t) => t.values[t.index]);
  model.sample(0.2);
  assert.deepEqual(eyes(), [0.25, 0.25]);
  smile.weight = 1;
  model.sample(0.4);
  assert.deepEqual(eyes(), [1, 1]);
  smile.weight = null;
  model.sample(0.2);
  assert.deepEqual(eyes(), [0.25, 0.25]);
  model.dispose();
});

test('outfit groups are mutually exclusive', () => {
  const model = new Subject(preview());
  for (const outfit of ['Field', 'Orbit']) {
    model.wear(outfit);
    for (const [name, nodes] of model.outfits) assert.equal(nodes[0].visible, name === outfit);
  }
  model.dispose();
});

test('motion naming, invalid file recovery and unpacked limit', async () => {
  const files = ['a.glb', 'b.pmx', 'test.motion.glb', 'pose.vmd'].map((name) => new File(['bad'], name));
  const pack = await collect(files);
  assert.deepEqual(
    pack.models.map((m) => m.name),
    ['a.glb', 'b.pmx'],
  );
  assert.deepEqual(
    pack.motions.map((m) => m.name),
    ['test.motion.glb', 'pose.vmd'],
  );
  await assert.rejects(() => loadModel(pack.models[0], []), /binary glTF/);
  await assert.rejects(() => collect([{ name: 'huge.zip', size: 300 * 1024 ** 2 }]), /smaller/);
});

test('folder imports keep texture paths distinct across outfit subfolders', async () => {
  const files = ['A/model.pmx', 'B/model.pmx', 'A/tex/eye.png', 'B/tex/eye.png'].map((path) => {
    const file = new File([path], path.split('/').pop());
    Object.defineProperty(file, 'webkitRelativePath', { value: path });
    return file;
  });
  const { models } = await collect(files);
  assert.deepEqual(models.map((m) => m.path), ['A/model.pmx', 'B/model.pmx']);
  assert.equal(await models[0].entries.get('A/tex/eye.png').text(), 'A/tex/eye.png');
  assert.equal(await models[1].entries.get('B/tex/eye.png').text(), 'B/tex/eye.png');
});
