export const revisionSchema = {
  review: {
    status: 'pending',
    approved: false,
    notes: []
  },
  revision: {
    id: 'revision_001',
    sceneId: 'scene_001',
    description: '',
    status: 'pending',
    createdAt: null,
    completedAt: null
  },
  videoVersion: {
    version: 1,
    status: 'preview',
    file: '',
    createdAt: null,
    approvedAt: null
  }
};
