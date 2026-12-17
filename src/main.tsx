import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/600.css'
import { DesktopUI } from './components/ui/provider'
import App from './App'
import { applyTheme } from './theme/tokens'
import './index.css'

// 在首次绘制前把设计令牌（A′ 石墨绿 + 动效令牌）写入 :root。
applyTheme();

// 禁用 webview 默认右键上下文菜单（Reload / Inspect Element）
document.addEventListener('contextmenu', (e) => e.preventDefault());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DesktopUI>
      <App />
    </DesktopUI>
  </React.StrictMode>,
)
