/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Absolute origin of the API for native shells and split deployments, e.g. "https://app.example.com". */
  readonly VITE_API_URL?: string;
  /** "true" includes the /dev/ui component gallery in a production build (it is always on in development). */
  readonly VITE_ENABLE_UI_GALLERY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
