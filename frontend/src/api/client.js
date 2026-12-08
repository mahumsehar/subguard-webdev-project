// One small wrapper around fetch() so every page talks to Django the same way.
// It adds the login token, turns server errors into readable messages,
// and tells the app when the token has expired.

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";
const TOKEN_KEY = "subguard_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(message, status = 0, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields; // e.g. { amount: "Amount must be greater than 0." }
  }
}

let unauthorizedHandler = null;
export function onUnauthorized(fn) {
  unauthorizedHandler = fn;
}

// Django REST Framework sends errors like { amount: ["..."] } or { detail: "..." }
function parseErrors(data, status) {
  if (!data || typeof data !== "object") {
    return { message: `Something went wrong (error ${status}).`, fields: {} };
  }
  const fields = {};
  let message = typeof data.detail === "string" ? data.detail : "";
  for (const [key, value] of Object.entries(data)) {
    if (key === "detail") continue;
    const text = Array.isArray(value) ? value[0] : String(value);
    if (key === "non_field_errors") message = message || text;
    else fields[key] = text;
  }
  if (!message) {
    message = Object.keys(fields).length
      ? "Please fix the highlighted fields."
      : `Something went wrong (error ${status}).`;
  }
  return { message, fields };
}

export async function request(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (auth && token) headers.Authorization = `Token ${token}`;

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    // fetch only throws when the server cannot be reached at all
    throw new ApiError("Cannot reach the server. Check that the Django backend is running.");
  }

  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && auth && unauthorizedHandler) unauthorizedHandler();
    const { message, fields } = parseErrors(data, response.status);
    throw new ApiError(message, response.status, fields);
  }
  return data;
}

export const api = {
  get: (path, opts) => request(path, opts),
  post: (path, body, opts) => request(path, { ...opts, method: "POST", body }),
  patch: (path, body, opts) => request(path, { ...opts, method: "PATCH", body }),
  del: (path, opts) => request(path, { ...opts, method: "DELETE" }),
};
