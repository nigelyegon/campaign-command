let inMemoryAccessToken: string | null = null;

export const setAccessToken = (token: string | null) => {
  inMemoryAccessToken = token;
};

export const getAccessToken = () => inMemoryAccessToken;

let refreshPromise: Promise<string | null> | null = null;

const attemptTokenRefresh = async (): Promise<string | null> => {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/auth/web/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) {
      setAccessToken(null);
      return null;
    }
    const data = await res.json();
    setAccessToken(data.accessToken);
    return data.accessToken;
  } catch {
    setAccessToken(null);
    return null;
  }
};

export const apiClient = async (endpoint: string, options: RequestInit = {}) => {
  // Fail fast if environment variable is missing
  if (!process.env.NEXT_PUBLIC_API_BASE_URL) {
    console.error("CRITICAL: NEXT_PUBLIC_API_BASE_URL is not defined in .env.local");
    throw new Error("API URL is not configured.");
  }

  const url = `${process.env.NEXT_PUBLIC_API_BASE_URL}${endpoint}`;
  const headers = new Headers(options.headers || {});

  if (inMemoryAccessToken) headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  if (!headers.has('Content-Type') && options.method !== 'GET') headers.set('Content-Type', 'application/json');

  const fetchOptions: RequestInit = { ...options, headers, credentials: 'include' };
  let response = await fetch(url, fetchOptions);

  const isAuthEndpoint =
    endpoint.includes("/auth/web/login") ||
    endpoint.includes("/auth/web/register") ||
    endpoint.includes("/auth/web/logout") ||
    endpoint.includes("/auth/web/refresh");

  if (response.status === 401 && !isAuthEndpoint) {
    if (!refreshPromise) refreshPromise = attemptTokenRefresh();
    const newToken = await refreshPromise;
    refreshPromise = null;

    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      response = await fetch(url, { ...fetchOptions, headers });
    }
  }

  // SAFETY NET: Check if the response is actually JSON before parsing
  const contentType = response.headers.get("content-type");
  if (!contentType || !contentType.includes("application/json")) {
    // If it's not JSON, consume it as text so we can see what the server actually returned
    const text = await response.text();
    console.error(`API Error (${response.status}): Expected JSON but received:`, text.substring(0, 100));
    throw new Error(`Server returned an unexpected response. Check the console for details.`);
  }

  return response;
};