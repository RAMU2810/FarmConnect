const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
).replace(/\/+$/, '');
const SOCKET_BASE_URL = typeof window === 'undefined' ? 'http://localhost' : window.location.origin;
export const API_SOCKET_URL = new URL(API_BASE_URL, SOCKET_BASE_URL).origin;

export const resolveImageUrl = (imageUrl) => {
  if (!imageUrl || !imageUrl.startsWith('/') || imageUrl.startsWith('//')) return imageUrl || '';
  return new URL(imageUrl, API_BASE_URL).href;
};

export const requestApi = async (path, { method = 'GET', body } = {}) => {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const token = localStorage.getItem('authToken');
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body !== undefined ? { body: isFormData ? body : JSON.stringify(body) } : {})
  });

  let result = null;
  if (response.status !== 204) {
    try {
      result = await response.json();
    } catch {
      throw new Error('The server returned an invalid response. Please try again.');
    }
  }

  if (!response.ok || result?.success === false) {
    throw new Error(result?.message || 'The request could not be completed.');
  }
  return result;
};

export const getApi = (path) => requestApi(path);
export const postApi = (path, body) => requestApi(path, { method: 'POST', body });
export const patchApi = (path, body) => requestApi(path, { method: 'PATCH', body });
export const deleteApi = (path) => requestApi(path, { method: 'DELETE' });
