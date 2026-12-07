import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import HomeView from './views/HomeView'
import MindView from './views/MindView'
import NavFx from './components/NavFx'
import './index.css'
import './styles/glass.css'
import './styles/mono.css'

/**
 * 路由（PRD §2.1）：
 * /              -> 初始页：弧形学科轮盘（v1.1 起）
 * /view/mind     -> 脑图视图：学科核心 + 分类药丸 + 曲线扇出知识点（v1.2 起，?d=学科名）
 *
 * 旧版视图（/view/archive 直角硬朗、/view/stream 瀑布流，及 immersive / library / people
 * 三个别名）已全部下线，源码与配套卡面组件一并清除；旧书签由通配路由送回轮盘。
 */
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      {/* 跨页转场遮罩：常驻在 Routes 之外，所以切路由时不会被卸载 */}
      <NavFx />
      <Routes>
        <Route path="/" element={<HomeView />} />
        <Route path="/view/mind" element={<MindView />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  </StrictMode>,
)
