export function MacSection() {
  return (
    <section className="mac-section section" id="mac" aria-labelledby="mac-title">
      <div className="mac-copy">
        <h2 id="mac-title">为你的 Mac，也为你的习惯。</h2>
        <p>为编辑器设置一个全局快捷键。在其他应用里按下它就能呼出编辑器，再按一次即可隐藏窗口。</p>
        <blockquote>从上次停下的地方继续写。</blockquote>
        <ul>
          <li>本地文件工作流</li>
          <li>快捷键与字号可配置</li>
          <li>恢复上次打开的文件</li>
        </ul>
      </div>
      <div className="mac-visual" aria-hidden="true">
        <span className="mac-glyph">⌘</span>
        <strong>本地优先</strong>
        <span className="mac-tag">macOS</span>
      </div>
    </section>
  )
}
