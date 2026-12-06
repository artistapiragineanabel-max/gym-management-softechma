
/**
 * Cliente para la consola privada SOFTECHMA.
 * La clave maestra solo se utiliza para iniciar sesión.
 * El token temporal se conserva en memoria y no se guarda en el navegador.
 */
export class SoftechmaAdminApi {
  constructor({ baseUrl = '/api' } = {}) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.token = null;
  }

  async login(adminKey) {
    if (!adminKey || adminKey.length < 32) {
      throw new Error('Ingresá la clave privada de administración SOFTECHMA.');
    }

    const response = await fetch(`${this.baseUrl}/softechma/session`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ adminKey })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || `Error HTTP ${response.status}`);
    }

    this.token = data.token;
    return { expiresIn: data.expiresIn };
  }

  logout() {
    this.token = null;
  }

  async request(path, { method = 'GET', body } = {}) {
    if (!this.token) {
      throw new Error('Primero iniciá sesión en la administración SOFTECHMA.');
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || `Error HTTP ${response.status}`);
    }

    return data;
  }

  overview() {
    return this.request('/softechma/overview');
  }

  gyms() {
    return this.request('/softechma/gyms');
  }

  licenses() {
    return this.request('/softechma/licenses');
  }

  issueLicense(data) {
    return this.request('/softechma/licenses', {
      method: 'POST',
      body: data
    });
  }

  updateGym(id, changes) {
    return this.request(`/softechma/gyms/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: changes
    });
  }

  updateLicense(id, changes) {
    return this.request(`/softechma/licenses/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: changes
    });
  }

  createTrial(data) {
    return this.request('/softechma/trials', {
      method: 'POST',
      body: data
    });
  }
}

