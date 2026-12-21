import axios from "axios";
import { useEffect, useState } from "react";
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://127.0.0.1:5000/api",
  withCredentials: true,
  timeout: 12000,
});
api.interceptors.response.use(
  (r) => r.data.data,
  (e) => {
    if (e.response?.status === 401) window.dispatchEvent(new Event("expired"));
    return Promise.reject(
      e.response?.data?.message
        ? e.response.data
        : { message: "Connection failed. Check the API and retry." },
    );
  },
);
export function useData(url, revision = 0) {
  const [state, set] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    const save = (value) => {
      if (!controller.signal.aborted) set({ url, revision, ...value });
    };
    api.get(url, { signal: controller.signal }).then(
      (data) => save({ data }),
      (error) => save({ error }),
    );
    return () => controller.abort();
  }, [url, revision]);
  return state.url === url && revision === state.revision ? state : {};
}
