import { defineAnimationClip } from './rig.js';

const track = (part, property, values) => ({
  part,
  property,
  keyframes: values.map(([time, value, easing]) => ({
    time, value, ...(easing ? { easing } : {})
  }))
});

export function createHumanoidAnimations() {
  const gait = Array.from({ length: 17 }, (_, i) => {
    const time = i * 0.05;
    const phase = time / 0.8;
    const s = Math.sin(phase * Math.PI * 2);
    const c = Math.cos(phase * Math.PI * 2);
    return {
      time,
      leftArm: -22 * s,
      rightArm: 22 * s,
      leftElbow: 18 + 8 * c,
      rightElbow: 18 - 8 * c,
      leftHip: 26 * s,
      rightHip: -26 * s,
      leftKnee: -Math.max(0, -c) * 40,
      rightKnee: -Math.max(0, c) * 40,
      bob: Math.abs(c) * 0.04
    };
  });

  const radians = value => value * Math.PI / 180;
  const gaitTrack = (part, property, field) =>
    track(part, property, gait.map(k => [k.time, radians(k[field])]));

  const walk = defineAnimationClip({
    id: 'walk',
    duration: 0.8,
    loop: true,
    tracks: [
      gaitTrack('leftUpperArm', 'rotation', 'leftArm'),
      gaitTrack('rightUpperArm', 'rotation', 'rightArm'),
      gaitTrack('leftForearm', 'rotation', 'leftElbow'),
      gaitTrack('rightForearm', 'rotation', 'rightElbow'),
      gaitTrack('leftUpperLeg', 'rotation', 'leftHip'),
      gaitTrack('rightUpperLeg', 'rotation', 'rightHip'),
      gaitTrack('leftLowerLeg', 'rotation', 'leftKnee'),
      gaitTrack('rightLowerLeg', 'rotation', 'rightKnee'),
      track('torso', 'y', gait.map(k => [k.time, k.bob]))
    ]
  });

  const idle = defineAnimationClip({
    id: 'idle', duration: 2.4, loop: true,
    tracks: [
      track('torso','y',[[0,0],[1.2,.012,'smooth'],[2.4,0]]),
      track('head','rotation',[[0,0],[1.2,.025,'smooth'],[2.4,0]]),
      track('leftUpperArm','rotation',[[0,0],[1.2,.018,'smooth'],[2.4,0]]),
      track('rightUpperArm','rotation',[[0,0],[1.2,-.018,'smooth'],[2.4,0]]),
      track('leftForearm','rotation',[[0,0],[1.2,.025,'smooth'],[2.4,0]]),
      track('rightForearm','rotation',[[0,0],[1.2,-.025,'smooth'],[2.4,0]])
    ]
  });

  const talk = defineAnimationClip({
    id: 'talk', duration: 1.4, loop: true,
    tracks: [
      track('torso','y',[[0,0],[.35,.018,'smooth'],[.7,0],[1.05,.012,'smooth'],[1.4,0]]),
      track('head','rotation',[[0,-.02],[.35,.035,'smooth'],[.7,-.015],[1.05,.025],[1.4,-.02]]),
      track('leftUpperArm','rotation',[[0,0],[.35,-.12],[.7,-.04],[1.05,-.15],[1.4,0]]),
      track('rightUpperArm','rotation',[[0,0],[.35,.12],[.7,.04],[1.05,.15],[1.4,0]]),
      track('leftForearm','rotation',[[0,-.015],[.35,-.04],[.7,-.01],[1.05,-.035],[1.4,-.015]]),
      track('rightForearm','rotation',[[0,.015],[.35,.04],[.7,.01],[1.05,.035],[1.4,.015]]),
      track('leftHand','rotation',[[0,0],[.35,.02],[.7,-.01],[1.05,.02],[1.4,0]]),
      track('rightHand','rotation',[[0,0],[.35,-.02],[.7,.01],[1.05,-.02],[1.4,0]])
    ]
  });

  const wave = defineAnimationClip({
    id: 'wave', duration: 1.2, loop: true,
    tracks: [
      track('torso','rotation',[[0,-.025],[.3,.025],[.6,-.02],[.9,.02],[1.2,-.025]]),
      track('head','rotation',[[0,-.04],[.6,.035,'smooth'],[1.2,-.04]]),
      track('rightUpperArm','rotation',[[0,-.45],[.3,-.55],[.6,-.45],[.9,-.55],[1.2,-.45]]),
      track('rightForearm','rotation',[[0,-.18],[.3,-.24],[.6,-.18],[.9,-.24],[1.2,-.18]]),
      track('rightHand','rotation',[[0,-.035],[.3,.035],[.6,-.035],[.9,.035],[1.2,-.035]])
    ]
  });

  const surprised = defineAnimationClip({
    id: 'surprised', duration: 1.1, loop: false,
    tracks: [
      track('torso','y',[[0,0],[.18,.08,'ease-out'],[.5,.035],[1.1,0,'smooth']]),
      track('head','rotation',[[0,0],[.18,-.12,'ease-out'],[.5,-.07],[1.1,0,'smooth']]),
      track('leftUpperArm','rotation',[[0,0],[.2,-.55,'ease-out'],[.65,-.45],[1.1,0,'smooth']]),
      track('rightUpperArm','rotation',[[0,0],[.2,.55,'ease-out'],[.65,.45],[1.1,0,'smooth']]),
      track('leftForearm','rotation',[[0,0],[.2,-.07,'ease-out'],[1.1,-.04]]),
      track('rightForearm','rotation',[[0,0],[.2,.07,'ease-out'],[1.1,.04]]),
      track('leftHand','rotation',[[0,0],[.2,-.025],[1.1,0]]),
      track('rightHand','rotation',[[0,0],[.2,.025],[1.1,0]]),
      track('leftLowerLeg','rotation',[[0,0],[.2,-.12],[.5,-.06],[1.1,0]]),
      track('rightLowerLeg','rotation',[[0,0],[.2,-.12],[.5,-.06],[1.1,0]])
    ]
  });

  return Object.freeze({ walk, idle, talk, wave, surprised });
}

export function filterAnimationsForRig(clips, rig) {
  if (!Array.isArray(clips) || !rig?.parts) {
    throw new Error('Animation clips and a valid rig are required.');
  }
  return clips.map(clip => ({
    ...clip,
    tracks: clip.tracks.filter(item => Boolean(rig.parts[item.part]))
  })).filter(clip => clip.tracks.length > 0);
}
