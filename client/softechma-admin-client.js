/**
 * Cliente opcional para la consola privada SOFTECHMA.
 * La clave administrativa se conserva solo en memoria; nunca se persiste en el navegador.
 */
export class SoftechmaAdminApi {
  constructor({ baseUrl = '/api', adminKeyProvider } = {}) {
    if (typeof adminKeyProvider !== 'function') throw new TypeError('Se requiere adminKeyProvider.');
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.adminKeyProvider = adminKeyProvider;
  }
  async request(path, { method = 'GET', body } = {}) {
    const key = this.adminKeyProvider();
    if (!key || key.length < 32) throw new Error('Ingresá la clave privada de administración SOFTECHMA.');
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Platform-Admin-Key': key },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Error HTTP ${response.status}`);
    return data;
  }
  overview() { return this.request('/softechma/overview'); }
  gyms() { return this.request('/softechma/gyms'); }
  licenses() { return this.request('/softechma/licenses'); }
  issueLicense(data) { return this.request('/softechma/licenses', { method: 'POST', body: data }); }
  updateGym(id, changes) { return this.request(`/softechma/gyms/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes }); }
  updateLicense(id, changes) { return this.request(`/softechma/licenses/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes }); }
createTrial(data) {
  return this.request('/softechma/trials', {
    method: 'POST',
    body: data
  });
}
}
