/** GYM MANAGEMENT · SOFTECHMA
 * Cliente HTTP sin dependencias. No almacena contraseñas.
 * En producción, servir el frontend desde el mismo origen y preferir cookie HttpOnly.
 */
export class GymApi {
  constructor({ baseUrl = '/api', tokenProvider = () => sessionStorage.getItem('gym_access_token'), onUnauthorized = () => {} } = {}) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.tokenProvider = tokenProvider;
    this.onUnauthorized = onUnauthorized;
  }
  async request(path, { method = 'GET', body, headers = {} } = {}) {
    const token = this.tokenProvider();
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) this.onUnauthorized();
    if (!response.ok) throw new Error(data.error || `Error HTTP ${response.status}`);
    return data;
  }
  async login({ gymSlug, username, password }) {
    const data = await this.request('/auth/login', { method: 'POST', body: { gymSlug, username, password } });
    sessionStorage.setItem('gym_access_token', data.token);
    return data;
  }
  logout() { sessionStorage.removeItem('gym_access_token'); }
  me() { return this.request('/me'); }
  bootstrapData() { return this.request('/bootstrap-data'); }
  list(resource, params = {}) { const q = new URLSearchParams(params); return this.request(`/resources/${encodeURIComponent(resource)}${q.size ? `?${q}` : ''}`); }
  create(resource, data) { return this.request(`/resources/${encodeURIComponent(resource)}`, { method: 'POST', body: data }); }
  update(resource, id, data) { return this.request(`/resources/${encodeURIComponent(resource)}/${encodeURIComponent(id)}`, { method: 'PUT', body: data }); }
  remove(resource, id) { return this.request(`/resources/${encodeURIComponent(resource)}/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
  attendance(params = {}) { const q = new URLSearchParams(params); return this.request(`/resources/attendances${q.size ? `?${q}` : ''}`); }
  enter(studentId) { return this.request('/attendance/entry', { method: 'POST', body: { studentId } }); }
  exit(attendanceId) { return this.request(`/attendance/${encodeURIComponent(attendanceId)}/exit`, { method: 'POST' }); }
  currentCash() { return this.request('/cash/current'); }
  cashMovements(id) { return this.request(`/cash/${encodeURIComponent(id)}/movements`); }
  openCash(openingAmount) { return this.request('/cash/open', { method: 'POST', body: { openingAmount } }); }
  cashMovement(id, movement) { return this.request(`/cash/${encodeURIComponent(id)}/movements`, { method: 'POST', body: movement }); }
  closeCash(id, countedAmount) { return this.request(`/cash/${encodeURIComponent(id)}/close`, { method: 'POST', body: { countedAmount } }); }
  pay(payment) { return this.request('/payments', { method: 'POST', body: payment }); }
  payments(params = {}) { const q = new URLSearchParams(params); return this.request(`/payments${q.size ? `?${q}` : ''}`); }
  memberships(params = {}) { const q = new URLSearchParams(params); return this.request(`/memberships${q.size ? `?${q}` : ''}`); }
  createMembership(membership) { return this.request('/memberships', { method: 'POST', body: membership }); }
  cancelMembership(id, reason) { return this.request(`/memberships/${encodeURIComponent(id)}/cancel`, { method: 'PATCH', body: { reason } }); }
  debts(params = {}) { const q = new URLSearchParams(params); return this.request(`/debts${q.size ? `?${q}` : ''}`); }
  createDebt(debt) { return this.request('/debts', { method: 'POST', body: debt }); }
  users() { return this.request('/users'); }
  createUser(user) { return this.request('/users', { method: 'POST', body: user }); }
  updateUser(id, changes) { return this.request(`/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes }); }
  licenseStatus() { return this.request('/license/status'); }
  dashboardSummary() { return this.request('/dashboard/summary'); }
  financialReport(params = {}) { const q = new URLSearchParams(params); return this.request(`/reports/financial${q.size ? `?${q}` : ''}`); }
  updateGymSettings(settings) { return this.request('/settings/gym', { method: 'PATCH', body: settings }); }
  auditLogs() { return this.request('/audit'); }
  notifications() { return this.request('/notifications'); }
  createNotification(notification) { return this.request('/notifications', { method: 'POST', body: notification }); }
  markNotificationRead(id) { return this.request(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }); }
  deleteNotification(id) { return this.request(`/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
  routines(params = {}) { const q = new URLSearchParams(params); return this.request(`/routines${q.size ? `?${q}` : ''}`); }
  createRoutine(routine) { return this.request('/routines', { method: 'POST', body: routine }); }
  updateRoutine(id, changes) { return this.request(`/routines/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes }); }
  nutritionPlans(params = {}) { const q = new URLSearchParams(params); return this.request(`/nutrition-plans${q.size ? `?${q}` : ''}`); }
  createNutritionPlan(plan) { return this.request('/nutrition-plans', { method: 'POST', body: plan }); }
  updateNutritionPlan(id, changes) { return this.request(`/nutrition-plans/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes }); }
  progress(params = {}) { const q = new URLSearchParams(params); return this.request(`/progress${q.size ? `?${q}` : ''}`); }
  addProgressRecord(record) { return this.request('/progress', { method: 'POST', body: record }); }
}
export const gymApi = new GymApi({ onUnauthorized: () => sessionStorage.removeItem('gym_access_token') });
