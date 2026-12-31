import * as THREE from 'three';
import { imageCard } from '/engine/src/layer.js';
import {
  defineRig,
  defineCharacterAsset,
  defineAnimationClip
} from '/engine/src/rig.js';
import { createHumanoidAnimations, filterAnimationsForRig } from '/engine/src/character-animations.js';
import { createAnimatedRigCharacter } from '/engine/src/rig-renderer.js';

export const NAME = 'character-visual-test';
export const FPS = 24;
export const DUR = 8;
export const CUES = [];
export const LINES = [];

const S = 2.68 / 405;

const rig = defineRig({
  id: 'main-character-rig',
  parts: [
    { id: 'torso', parent: null },
    { id: 'head', parent: 'torso', rest: { x: -17 * S, y: 307 * S } },
    { id: 'leftUpperLeg', parent: 'torso', rest: { x: -61 * S, y: -263 * S } },
    { id: 'rightUpperLeg', parent: 'torso', rest: { x: 52 * S, y: -263 * S } },
    { id: 'leftForearm', parent: 'torso', rest: { x: -93 * S, y: 17 * S } },
    { id: 'rightForearm', parent: 'torso', rest: { x: 104 * S, y: 17 * S } },
    { id: 'leftHand', parent: 'leftForearm', rest: { x: -29 * S, y: -142 * S } },
    { id: 'rightHand', parent: 'rightForearm', rest: { x: 9 * S, y: -142 * S } },
    { id: 'leftFoot', parent: 'leftUpperLeg', rest: { x: -41 * S, y: -140 * S } },
    { id: 'rightFoot', parent: 'rightUpperLeg', rest: { x: 41 * S, y: -140 * S } }
  ]
});

const definitions = [
  ['01_back_left_leg', 'leftUpperLeg', 103, 287, 51, 143, 1],
  ['02_back_right_leg', 'rightUpperLeg', 103, 287, 52, 143, 2],
  ['03_back_left_arm', 'leftForearm', 146, 225, 73, 112, 3],
  ['04_back_right_arm', 'rightForearm', 144, 225, 72, 112, 4],
  ['05_torso', 'torso', 223, 320, 111, 160, 5],
  ['06_head', 'head', 380, 326, 190, 163, 6],
  ['07_front_left_hand', 'leftHand', 94, 120, 47, 60, 7],
  ['08_front_right_hand', 'rightHand', 94, 120, 47, 60, 8],
  ['09_front_left_foot', 'leftFoot', 145, 82, 72, 41, 9],
  ['10_front_right_foot', 'rightFoot', 145, 82, 73, 41, 10]
];

const asset = defineCharacterAsset({
  id: 'character_001',
  name: 'Main Protagonist',
  rig,
  layers: definitions.map(([file, part, width, height, px, py, zIndex]) => ({
    id: file,
    part,
    src: `/characters/${file}.png`,
    width: width * S,
    height: height * S,
    pivot: { x: px * S, y: py * S },
    z: zIndex * 0.001,
    zIndex
  }))
});

const original = createHumanoidAnimations();

const clips = Object.values(original).map(clip =>
  defineAnimationClip({
    id: clip.id,
    duration: clip.duration,
    loop: clip.loop,
    tracks: clip.tracks.map(track => ({
      ...track,
      keyframes: track.keyframes.map(keyframe => ({
        ...keyframe,
        value: track.property === 'rotation'
          ? keyframe.value * 0.55
          : keyframe.value
      }))
    }))
  })
);

const compatibleClips = filterAnimationsForRig(clips, rig);

let background;
let mainCharacter;
let supportingCharacter;

export async function setup(ctx) {
  const { scene, cam } = ctx;

  background = imageCard(
    scene, 24, 13.5,
    '/backgrounds/library/background-integration-test/processed/background.png',
    { pos: [0, 0, -5], fit: 'cover', order: 0 }
  );

  mainCharacter = createAnimatedRigCharacter(
    scene,
    asset,
    compatibleClips,
    { unit: 1, z: 0 }
  );

  mainCharacter.root.position.set(-2.4, -0.1, 0);
  mainCharacter.play('walk', 0);

  supportingCharacter = imageCard(
    scene, 2.55, 6.8,
    '/stories/character-visual-test/assets/support-transparent.png',
    { pos: [2.4, -0.1, 0], fit: 'contain', order: 20, transparent: true }
  );

  cam.position.set(0, 0, 15);
  cam.lookAt(0, 0, 0);
  cam.fov = 35;
  cam.updateProjectionMatrix();

  await Promise.all([
    background.userData.imageReady,
    supportingCharacter.userData.imageReady,
    mainCharacter.ready
  ]);
}

export function frame(t) {
  mainCharacter.update(t);

  return {
    bars: 0,
    vignette: 0.25,
    grain: 0.008,
    bloom: 0
  };
}
