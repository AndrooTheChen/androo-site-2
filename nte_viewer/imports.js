import { LoadingManager, PropertyBinding } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const MAX = 256 * 1024 ** 2;
const model = /\.(?:glb|pmx|pmd)$/i;
const motion = /(?:\.vmd|\.motion\.glb)$/i;
const supported = /\.(?:glb|pmx|pmd|vmd|png|jpg|jpeg|webp|bmp|spa|sph|tga)$/i;
const filename = (path) => path.split('/').pop();

function localPath(path) {
  const result = [];
  for (const part of path.replaceAll('\\', '/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') result.pop();
    else result.push(part);
  }
  return result.join('/').normalize('NFC');
}

export async function collect(files, motionOnly = false) {
  const entries = new Map();
  let size = 0;
  const accept = (name, length) => {
    if (!supported.test(name) || name.includes('__MACOSX/') || filename(name).startsWith('._'))
      return false;
    size += length;
    if (size > MAX) throw Error('Select a smaller set of files (256 MiB unpacked limit).');
    return true;
  };
  for (const file of files) {
    if (!file.webkitRelativePath && /\.zip$/i.test(file.name)) {
      if (file.size > MAX) throw Error('Select a file smaller than 256 MiB.');
      const { unzipSync } = await import('fflate');
      const members = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter: (entry) => accept(entry.name, entry.originalSize),
      });
      for (const [name, data] of Object.entries(members)) entries.set(localPath(name), new Blob([data]));
    } else if (accept(file.name, file.size)) {
      // A browser File may still depend on a path on disk. Snapshot the bytes
      // so switching back works even if the source folder has moved.
      const path = localPath(file.webkitRelativePath || file.name);
      entries.set(path, new Blob([await file.arrayBuffer()], { type: file.type }));
    }
  }
  const models = [],
    motions = [];
  for (const [path, blob] of entries) {
    const entry = { path, blob, entries, name: filename(path) };
    if (motion.test(path) || (motionOnly && /\.glb$/i.test(path))) motions.push(entry);
    else if (model.test(path)) models.push(entry);
  }
  if (!models.length && !motions.length)
    throw Error('Choose a GLB, PMX, PMD, VMD or a ZIP containing one.');
  return { models, motions };
}

// All glTF resources must be embedded. Reject references before parsing, even
// if a browser would otherwise permit the request via a same-origin URL.
async function glb(blob) {
  const bytes = await blob.arrayBuffer();
  const header = new DataView(bytes);
  if (
    bytes.byteLength < 20 ||
    header.getUint32(0, true) !== 0x46546c67 ||
    header.getUint32(4, true) !== 2 ||
    header.getUint32(8, true) !== bytes.byteLength ||
    header.getUint32(16, true) !== 0x4e4f534a
  )
    throw Error('Expected a binary glTF 2.0 file.');
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, header.getUint32(12, true))));
  for (const resource of [...(json.images || []), ...(json.buffers || [])]) {
    if (resource.uri && !resource.uri.startsWith('data:'))
      throw Error('Export a GLB with all textures and buffers embedded.');
  }
  const manager = new LoadingManager().setURLModifier((url) => {
    if (/^(blob:|data:)/.test(url)) return url;
    throw Error('External files are disabled.');
  });
  return new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
}

async function mmdModel(entry) {
  const { MMDLoader } = await import('@moeru/three-mmd');
  const urls = new Map(),
    missing = new Set(),
    paths = [...entry.entries.keys()];
  const manager = new LoadingManager();
  manager.setURLModifier((request) => {
    if (request.startsWith('data:')) return request;
    const path = localPath(request);
    let key = paths.find((p) => p === path) ?? paths.find((p) => p.toLowerCase() === path.toLowerCase());
    if (!key) {
      const matches = paths.filter((p) => filename(p).toLowerCase() === filename(path).toLowerCase());
      if (matches.length === 1) key = matches[0];
    }
    if (!key) {
      missing.add(path);
      return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aQJcAAAAASUVORK5CYII=';
    }
    if (!urls.has(key)) urls.set(key, URL.createObjectURL(entry.entries.get(key)));
    return urls.get(key);
  });
  // PMX assembly schedules texture reads after the initial file has loaded.
  const ready = new Promise((resolve) => {
    manager.onLoad = resolve;
  });
  manager.onError = (path) => missing.add(path);
  manager.itemStart('assembly');
  try {
    const mmd = await new MMDLoader(manager).loadAsync(entry.path);
    manager.itemEnd('assembly');
    await ready;
    return { name: entry.name, root: mmd.mesh, mmd, clips: [], missing: missing.size };
  } finally {
    for (const url of urls.values()) URL.revokeObjectURL(url);
  }
}

export function disposeGraph(root) {
  const resources = new Set();
  root.traverse((obj) => {
    if (obj.geometry) resources.add(obj.geometry);
    if (obj.skeleton) resources.add(obj.skeleton);
    for (const mat of [obj.material].flat().filter(Boolean)) {
      resources.add(mat);
      for (const prop of Object.values(mat)) if (prop?.isTexture) resources.add(prop);
    }
  });
  for (const resource of resources) {
    resource.dispose();
    resource.source?.data?.close?.();
  }
}

export async function loadMotion(entry, subject) {
  let clips;
  if (/\.vmd$/i.test(entry.name)) {
    if (!subject.mmd) throw Error('VMD motions need a PMX or PMD model.');
    const { buildAnimation, VmdObject } = await import('@moeru/three-mmd');
    const vmd = VmdObject.ParseFromBuffer(await entry.blob.arrayBuffer());
    clips = [buildAnimation(vmd, subject.root)];
  } else {
    if (subject.mmd) throw Error('Choose a VMD motion for this MMD model.');
    const data = await glb(entry.blob);
    clips = data.animations;
    disposeGraph(data.scene);
    clips = clips.filter((clip) =>
      clip.tracks.every((track) => {
        const { nodeName, propertyName } = PropertyBinding.parseTrackName(track.name);
        const target = PropertyBinding.findNode(subject.root, nodeName);
        return target && propertyName in target;
      }),
    );
  }
  clips = clips.filter((clip) => clip.tracks.length && clip.duration > 0);
  if (!clips.length) throw Error('No compatible motion tracks found. Check the rig and node names.');
  clips.forEach((clip) => {
    clip.name ||= entry.name;
  });
  return clips;
}

export async function loadModel(entry, motions) {
  let subject;
  if (/\.glb$/i.test(entry.name)) {
    const data = await glb(entry.blob);
    subject = {
      name: entry.name,
      root: data.scene,
      clips: data.animations.filter((clip) => clip.duration > 0),
    };
  } else subject = await mmdModel(entry);
  for (const motion of motions) {
    try {
      subject.clips.push(...(await loadMotion(motion, subject)));
    } catch {
      subject.skipped = (subject.skipped || 0) + 1;
    }
  }
  return subject;
}
