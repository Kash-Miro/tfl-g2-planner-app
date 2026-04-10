/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_TFL_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
