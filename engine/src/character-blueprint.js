import { defineRig } from './rig.js';

// Neutral humanoid skeleton.
// Coordinates are relative units; visual design belongs to the image layers.
export function createHumanoidRig({
  id = 'humanoid-v1',
  proportions = {}
} = {}) {
  const p = {
    neckY: 0.28,
    headY: 0.16,
    shoulderX: 0.19,
    shoulderY: 0.24,
    elbowY: 0.22,
    handY: 0.20,
    hipY: -0.28,
    kneeY: -0.25,
    footY: -0.23,
    ...proportions
  };

  const parts = [
    { id: 'root', parent: null },

    { id: 'torso', parent: 'root' },
    { id: 'neck', parent: 'torso', rest: { y: p.neckY } },
    { id: 'head', parent: 'neck', rest: { y: p.headY } },

    { id: 'leftUpperArm', parent: 'torso',
      rest: { x: -p.shoulderX, y: p.shoulderY } },
    { id: 'leftForearm', parent: 'leftUpperArm',
      rest: { y: -p.elbowY } },
    { id: 'leftHand', parent: 'leftForearm',
      rest: { y: -p.handY } },

    { id: 'rightUpperArm', parent: 'torso',
      rest: { x: p.shoulderX, y: p.shoulderY } },
    { id: 'rightForearm', parent: 'rightUpperArm',
      rest: { y: -p.elbowY } },
    { id: 'rightHand', parent: 'rightForearm',
      rest: { y: -p.handY } },

    { id: 'leftUpperLeg', parent: 'torso',
      rest: { x: -0.09, y: p.hipY } },
    { id: 'leftLowerLeg', parent: 'leftUpperLeg',
      rest: { y: -p.kneeY } },
    { id: 'leftFoot', parent: 'leftLowerLeg',
      rest: { y: -p.footY } },

    { id: 'rightUpperLeg', parent: 'torso',
      rest: { x: 0.09, y: p.hipY } },
    { id: 'rightLowerLeg', parent: 'rightUpperLeg',
      rest: { y: -p.kneeY } },
    { id: 'rightFoot', parent: 'rightLowerLeg',
      rest: { y: -p.footY } }
  ];

  const attachments = {
    headTop: { part: 'head', x: 0, y: 0.5 },
    leftHand: { part: 'leftHand', x: 0, y: 0 },
    rightHand: { part: 'rightHand', x: 0, y: 0 },
    back: { part: 'torso', x: 0, y: 0 },
    leftFoot: { part: 'leftFoot', x: 0, y: 0 },
    rightFoot: { part: 'rightFoot', x: 0, y: 0 }
  };

  return defineRig({ id, parts, attachments });
}
