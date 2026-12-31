export function createStoryPlan(topic, language = 'en') {
  const cleanTopic = String(topic || '').trim();

  if (cleanTopic.length < 10) {
    throw new Error('Konu en az 10 karakter olmalı.');
  }

  return {
    version: '2.0',
    project: {
      title: cleanTopic.slice(0, 60),
      topic: cleanTopic,
      language,
      duration: 900,
      fps: 24,
      aspectRatio: '16:9'
    },
    story: {
      hook: '',
      synopsis: '',
      script: '',
      ending: ''
    },
    characters: [],
    scenes: [],
    voiceLines: [],
    production: {
      status: 'draft',
      visualStyle: 'approved-2d-cartoon',
      renderEngine: 'threejs-ffmpeg'
    }
  };
}
