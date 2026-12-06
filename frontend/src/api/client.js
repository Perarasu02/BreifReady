/**
 * REST API client for BriefReady Flask backend.
 */

const configuredApiBase = import.meta.env.VITE_API_BASE_URL?.trim();
const API_BASE = (configuredApiBase || "/api").replace(/\/$/, "");

async function requestJson(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export const api = {
  getHealth: () => requestJson("/health"),
  getSamples: () => requestJson("/samples"),
  checkPii: (text) =>
    requestJson("/pii-check", {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
  listProjects: () => requestJson("/projects"),
  createProject: (title, clientName = "") =>
    requestJson("/projects", {
      method: "POST",
      body: JSON.stringify({ title, client_name: clientName }),
    }),
  getProject: (projectId) => requestJson(`/projects/${projectId}`),
  deleteProject: (projectId) =>
    requestJson(`/projects/${projectId}`, { method: "DELETE" }),
  analyzeRequest: (projectId, payload) =>
    requestJson(`/projects/${projectId}/analyze`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateBrief: (projectId, updates) =>
    requestJson(`/projects/${projectId}/brief`, {
      method: "PUT",
      body: JSON.stringify(updates),
    }),
  simulateImpact: (projectId, changeType, requirementText, selectedRequirement = "") =>
    requestJson(`/projects/${projectId}/simulate-impact`, {
      method: "POST",
      body: JSON.stringify({
        change_type: changeType,
        requirement_text: requirementText,
        selected_requirement: selectedRequirement,
      }),
    }),
};
