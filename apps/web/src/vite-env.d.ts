/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Absolute origin of the API for native shells and split deployments, e.g. "https://app.example.com". */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
