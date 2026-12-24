export function MacSection() {
  return (
    <section className="mac-section section" id="mac" aria-labelledby="mac-title">
      <div className="mac-copy">
        <h2 id="mac-title">为你的 Mac，也为你的习惯。</h2>
        <p>本地文件直接读写，熟悉的桌面快捷键、字号与换行方式都由你决定。</p>
        <blockquote>智能功能适时出现，但不会接管你的工作流。</blockquote>
        <ul>
          <li>本地文件工作流</li>
          <li>快捷键与字号可配置</li>
          <li>AI 自动命名可选启用</li>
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
