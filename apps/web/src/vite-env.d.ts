/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the API Worker, injected by Alchemy at build time. */
  readonly VITE_API_URL: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
