import socket from './socket';

/* Actions */

const getAiIntegration = (projectId, headers) =>
  socket.get(`/projects/${projectId}/ai-integration`, undefined, headers);

const updateAiIntegration = (projectId, data, headers) =>
  socket.put(`/projects/${projectId}/ai-integration`, data, headers);

const deleteAiIntegration = (projectId, headers) =>
  socket.delete(`/projects/${projectId}/ai-integration`, undefined, headers);

const testAiIntegration = (projectId, data, headers) =>
  socket.post(`/projects/${projectId}/ai-integration/test`, data, headers);

const runCardAiTriage = (cardId, headers) =>
  socket.post(`/cards/${cardId}/ai-triage`, undefined, headers);

export default {
  getAiIntegration,
  updateAiIntegration,
  deleteAiIntegration,
  testAiIntegration,
  runCardAiTriage,
};
