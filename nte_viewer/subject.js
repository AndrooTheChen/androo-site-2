import { AnimationMixer, LoopOnce } from 'three';
import { disposeGraph } from './imports.js';

export class Subject {
  constructor(source) {
    Object.assign(this, source);
    this.mixer = new AnimationMixer(this.root);
    this.morphs = new Map();
    this.outfits = new Map();
    this.accessories = [];
    this.vertices = this.bones = 0;
    this.root.traverse((obj) => {
      if (obj.isBone) this.bones++;
      if (obj.isMesh) this.vertices += obj.geometry.attributes.position?.count || 0;
      for (const [name, index] of Object.entries(obj.morphTargetDictionary || {})) {
        if (!this.morphs.has(name)) this.morphs.set(name, { targets: [], weight: null });
        const values = obj.morphTargetInfluences;
        this.morphs.get(name).targets.push({ values, index, base: values[index] });
      }
      const outfit = obj.name.match(/^(?:Outfit|Costume)[_ -](.+)$/i);
      if (outfit) {
        if (!this.outfits.has(outfit[1])) this.outfits.set(outfit[1], []);
        this.outfits.get(outfit[1]).push(obj);
      }
      if (/^Accessory[_ -]/i.test(obj.name)) this.accessories.push(obj);
    });
    this.wear(this.outfits.keys().next().value);
    this.select(0);
  }
  wear(name) {
    this.outfit = name;
    for (const [label, objects] of this.outfits)
      objects.forEach((obj) => {
        obj.visible = name === label;
      });
  }
  restore() {
    this.mmd?.beforeUpdate();
    for (const { targets } of this.morphs.values()) {
      for (const t of targets)
        if (t.previous !== undefined) {
          t.values[t.index] = t.previous;
          t.previous = undefined;
        }
    }
  }
  select(index) {
    this.restore();
    this.mixer.stopAllAction();
    this.index = index;
    const clip = this.clips[index];
    this.duration = clip?.duration || 0;
    this.time = 0;
    this.action = clip ? this.mixer.clipAction(clip).reset().setLoop(LoopOnce, 1).play() : null;
    if (this.action) {
      this.action.paused = true;
      this.action.clampWhenFinished = true;
    }
    this.sample(0);
  }
  // Use absolute clip time for both playback and scrubbing. Restore solver and
  // morph state before each sample so reversing the playhead is deterministic.
  sample(time) {
    this.restore();
    this.time = Math.max(0, Math.min(time, this.duration));
    if (this.action) {
      this.action.time = this.time;
      this.mixer.update(0);
      this.mmd?.updateAnimation(this.mixer);
    }
    for (const { targets, weight } of this.morphs.values()) {
      if (weight !== null)
        for (const t of targets) {
          t.previous = t.values[t.index];
          t.values[t.index] = weight;
        }
    }
    this.mmd?.update(0);
  }
  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.mmd?.dispose();
    disposeGraph(this.root);
  }
}
