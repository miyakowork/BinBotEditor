import React from 'react'
import ReactDOM from 'react-dom/client'
import { DesktopUI } from './components/ui/provider'
import App from './App'
import './index.css'

// 禁用 webview 默认右键上下文菜单（Reload / Inspect Element）
document.addEventListener('contextmenu', (e) => e.preventDefault());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DesktopUI>
      <App />
    </DesktopUI>
  </React.StrictMode>,
)
