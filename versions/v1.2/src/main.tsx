import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Routes, Route, useLocation } from 'react-router-dom'
import HomeView from './views/HomeView'
import MindView from './views/MindView'
import ErrorView from './views/ErrorView'
import ErrorBoundary from './components/ErrorBoundary'
import NavFx from './components/NavFx'
import Immersive from './components/Immersive'
import { recordNav } from './lib/navHistory'
import './index.css'
import './styles/glass.css'
import './styles/mono.css'
import './styles/immersive.css'

/**
 * 路由（PRD §2.1）：
 * /              -> 初始页：弧形学科轮盘（v1.1 起）
 * /view/mind     -> 脑图视图：学科核心 + 分类药丸 + 曲线扇出知识点（v1.2 起，?d=学科名）
 * /error         -> 异常页的 500 变体，仅供人工预览样式，正常使用不会走到
 * *              -> 异常页 404：地址不存在，以及已下线的旧书签（/view/archive 等）
 *
 * 旧版视图（archive / stream / immersive / library / people）的源码与配套卡面
 * 组件已全部删除（IT-047），旧书签不再静默跳回轮盘，而是明确告知「这一页不在档案里」。
 */

/**
 * 路由落点记录器：把每次落点写进站内导航栈，异常页靠它区分
 * 「站内跳转过来」与「落地页直接进入」（见 lib/navHistory）。
 *
 * 用 effect 而不是在渲染里写：渲染阶段可能有多次重复调用（StrictMode），
 * 写存储这种副作用只应在提交后进行。
 */
function RouteTracker() {
  const loc = useLocation()
  useEffect(() => {
    recordNav(loc.pathname + loc.search)
  }, [loc.pathname, loc.search])
  return null
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      {/* 跨页转场遮罩：常驻在 Routes 之外，所以切路由时不会被卸载 */}
      <NavFx />
      {/* 全屏开关：所有视图共用，也常驻在 Routes 之外 */}
      <Immersive />
      <RouteTracker />
      {/* 崩溃兜底放在 Routes 外：某个视图崩掉时整页换成 500，而不是留一片空白 */}
      <ErrorBoundary>
        <Routes>
          <Route path="/" element={<HomeView />} />
          <Route path="/view/mind" element={<MindView />} />
          <Route path="/error" element={<ErrorView kind="error" />} />
          <Route path="*" element={<ErrorView />} />
        </Routes>
      </ErrorBoundary>
    </HashRouter>
  </StrictMode>,
)
