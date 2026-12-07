import { Component, type ErrorInfo, type ReactNode } from 'react'
import ErrorView from '../views/ErrorView'

/**
 * 渲染崩溃兜底（异常页 500）
 *
 * 只捕获**渲染期**异常（render / 生命周期 / 子组件构造）。事件回调里的异常
 * 不会冒到这里 —— 那是另一类问题，不该用一个整页替换来掩盖。
 *
 * 必须挂在 <HashRouter> 之内：ErrorView 要用 useNavigate / useLocation。
 */

interface Props {
  children: ReactNode
}

interface State {
  failed: boolean
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[exoBrain] 渲染异常:', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <ErrorView kind="error" onRecover={() => this.setState({ failed: false })} />
  }
}
