/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 置为 'true' 时使用本地 mock 数据渲染,后端未启动也能开发预览 */
  readonly VITE_USE_MOCK?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
