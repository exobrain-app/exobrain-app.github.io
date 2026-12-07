/// <reference types="vite/client" />

/**
 * Vite 注入的编译期环境类型（`import.meta.env`）。
 *
 * 唯一用到的是 BASE_URL —— public 资源的前缀。GitHub Pages 的仓库站点挂在
 * `/<repo>/` 子路径下，构建时由 CI 传 VITE_BASE 注入，本地开发仍是 `/`。
 */
interface ImportMetaEnv {
  readonly BASE_URL: string
  readonly VITE_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
