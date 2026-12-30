export const API_URL = window.__API_URL__ || (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");
const KEY = "di_token";

export const token = {
  get: () => localStorage.getItem(KEY),
  set: (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY)),
};

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn);

export class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data; }
}

const qs = (params) => {
  const p = Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== "");
  return p.length ? "?" + new URLSearchParams(p).toString() : "";
};

async function request(method, path, { body, params, raw, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth && token.get()) headers.Authorization = "Bearer " + token.get();
  let res;
  try {
    res = await fetch(API_URL + path + qs(params), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(`Can't reach the server at ${API_URL}. Is the backend running?`, 0);
  }
  if (raw && res.ok) return res.blob();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && auth && token.get()) onUnauthorized();
    throw new ApiError(data.message || `Request failed (${res.status})`, res.status, data);
  }
  return data;
}

export const api = {
  get: (path, params, opts) => request("GET", path, { ...opts, params }),
  post: (path, body = {}, opts) => request("POST", path, { ...opts, body }),
  put: (path, body = {}, opts) => request("PUT", path, { ...opts, body }),
  patch: (path, body = {}, opts) => request("PATCH", path, { ...opts, body }),
  del: (path, body, opts) => request("DELETE", path, { ...opts, body }),
};

/** Download an authenticated file (PDF / CSV) and save it. */
export async function download(path, filename, params) {
  const blob = await request("GET", path, { raw: true, params });
  saveBlob(blob, filename);
}

export function saveBlob(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Upload through the backend's signed-URL flow and return the file id. */
export async function uploadFile(module, entityId, file) {
  const r = await api.post("/api/files/upload-url", { module, entityId, fileName: file.name, mimeType: file.type, sizeBytes: file.size });
  const url = r.uploadUrl || r.url;
  const id = r.fileId || r.file?._id || r.id;
  const put = await fetch(url, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
  if (!put.ok) throw new ApiError("File upload failed. Check the storage (S3) settings on your backend.", put.status);
  await api.post(`/api/files/${id}/confirm`, {});
  return id;
}
