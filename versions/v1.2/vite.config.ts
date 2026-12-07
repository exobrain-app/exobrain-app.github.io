import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * base：部署到子路径时的资源前缀。
 *
 * 本地开发固定 '/'；GitHub Pages 的仓库站点挂在 `/<repo>/` 下，
 * 构建时由 CI 传 `VITE_BASE=/exobrain-site/` 注入，源码里不要再写死绝对路径 ——
 * JSX 里引用 public 资源统一走 `import.meta.env.BASE_URL`（见 MoonArt / HomeView / MindView）。
 */
const base = process.env.VITE_BASE || '/'

export default defineConfig({
  base,
  plugins: [react()],
  server: {
    port: 5180,
    /**
     * 必须显式绑定双栈。
     * 默认 host 为 'localhost' 时，Node 只解析到 IPv6 回环 [::1]，
     * 此时 http://127.0.0.1:5180 会被拒绝连接 —— 浏览器、IDE 预览面板、
     * 部分 curl/代理默认走 IPv4，表现为「本地打不开」。
     * '::' 是双栈通配地址，::1 与 127.0.0.1 同时可用（已在 5180 实测）。
     * 如需只允许本机 IPv4：改成 '127.0.0.1'；如不需要局域网访问也保持 '::' 即可。
     */
    host: '::',
    strictPort: false,
  },
})
