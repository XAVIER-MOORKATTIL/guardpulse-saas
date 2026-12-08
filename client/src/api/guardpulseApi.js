const API_BASE_URL = '/api'

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })

  const contentType = response.headers.get('content-type') || ''
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text()

  if (!response.ok) {
    const message = typeof payload === 'object' && payload?.error
      ? payload.error
      : `Request failed with status ${response.status}.`
    throw new Error(message)
  }

  return payload
}

const jsonBody = (body) => JSON.stringify(body)

export const getTenants = () => request('/tenants')
export const getRules = () => request('/rules')
export const getTelemetry = () => request('/telemetry')
export const auditRegex = (pattern) => request('/audit-regex', {
  method: 'POST',
  body: jsonBody({ pattern }),
})
export const updateTenantFailMode = (id, failMode) => request(`/tenants/${encodeURIComponent(id)}/fail-mode`, {
  method: 'PATCH',
  body: jsonBody({ failMode }),
})
export const createRule = (rule) => request('/rules', {
  method: 'POST',
  body: jsonBody(rule),
})
export const activateRule = (id) => request(`/rules/${encodeURIComponent(id)}/activate`, {
  method: 'PATCH',
})
export const updateRuleCanary = (id, payload) => request(`/rules/${encodeURIComponent(id)}/canary`, {
  method: 'PATCH',
  body: jsonBody(payload),
})
export const triggerKillSwitch = () => request('/gatekeeper/kill-switch', {
  method: 'POST',
})
