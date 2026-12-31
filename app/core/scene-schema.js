export const sceneSchema = {
  version: '2.0',

  scene: {
    id: 'scene_001',
    title: '',
    duration: 30,
    location: '',
    environmentId: '',
    atmosphere: '',
    narration: '',
    characters: [],
    actions: [],

    camera: {
      shot: 'wide',
      movement: 'static',
      angle: 'eye-level',
      path: [],
      shake: 0
    },

    visual: {
      background: '',
      backgroundSpec: {
        environmentType: '',
        setting: '',
        timeOfDay: '',
        weather: '',
        mood: '',
        visualKeywords: [],
        naturalPalette: []
      },
      lighting: '',
      lightingProfile: 'cinematic',
      effects: [],
      look: {
        focus: 0,
        coc: 0,
        range: 1,
        nearK: 0,
        bloom: 0,
        bloomAt: 0,
        sat: 1,
        contrast: 1,
        lift: 0,
        gain: 1,
        tint: [1, 1, 1],
        vignette: 0,
        vigSize: 1,
        flash: 0,
        grain: 0,
        fade: 0,
        bg: 0,
        tight: false
      }
    },

    audio: {
      ambience: '',
      soundEffects: [],
      music: '',
      voiceLines: []
    },

    transitions: {
      in: 'cut',
      out: 'cut',
      duration: 0
    }
  },

  character: {
    id: 'character_001',
    name: '',
    role: '',
    personality: '',
    backstory: '',

    appearance: {
      silhouette: '',
      height: 1,
      clothing: '',
      accessories: [],
      hood: false,
      hoodDark: false,
      hoodBack: false,
      strings: false,
      apron: false,
      hat: null,
      hatColor: '#222222',
      rim: '#ffffff',
      rimDir: 1,
      rimW: 1,
      px: 1,
      ink: '#08090d',
      face: 'neutral',
      extra: {}
    },

    voice: {
      type: '',
      tone: '',
      language: 'en',
      accent: '',
      pitch: '',
      speed: 1
    }
  }
};
