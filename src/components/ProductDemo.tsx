import { useState } from 'react'
import { useDemoSequence } from '../hooks/useDemoSequence'
import { useInView } from '../hooks/useInView'
import { useMotionPreferences } from '../hooks/useMotionPreferences'

const demoSteps = [
  { id: 'open', label: '打开文件' },
  { id: 'edit', label: '专注编辑' },
  { id: 'format', label: '离线格式化' },
  { id: 'preview', label: '实时预览' },
] as const

export function ProductDemo() {
  const { ref, inView } = useInView<HTMLElement>()
  const { reducedMotion, finePointer, touchCapable } = useMotionPreferences()
  const [manualStep, setManualStep] = useState<number | null>(null)
  const sequenceStep = useDemoSequence({
    active: inView && finePointer && !touchCapable && manualStep === null,
    reducedMotion: reducedMotion || touchCapable,
    stepCount: demoSteps.length,
  })
  const activeStep = manualStep ?? sequenceStep
  const activeStepId = demoSteps[activeStep].id
  const workspaceActive = activeStepId !== 'preview'
  const previewActive = activeStepId === 'preview'

  return (
    <section
      ref={ref}
      className="product-stage"
      aria-label="BinBotEditor 编辑工作流演示"
      data-demo-step={activeStepId}
    >
      <div className="editor-window">
        <div className="tab-row">
          <span data-demo-active={workspaceActive}>workspace.ts</span>
          <span data-demo-active={previewActive}>README.md</span>
          <span>settings.json</span>
          <span className="tab-add" aria-hidden="true">+</span>
        </div>
        <div className="editor-workspace">
          <aside className="tree" aria-label="文件列表">
            <b className="tree-head"><i aria-hidden="true">▾</i> src</b>
            <span data-demo-active={workspaceActive}>workspace.ts</span>
            <span data-demo-active={previewActive}>README.md</span>
            <span>settings.json</span>
            <span>components</span>
          </aside>
          <div className="editor-main">
            <pre aria-label="代码示例"><code>
              <span className="code-line" data-demo-active={activeStepId === 'open'}><span className="code-line-number">01</span><span><span className="code-keyword">const</span> workspace = <span className="code-function">createEditor</span>({'{'}</span></span>
              <span className="code-line" data-demo-active={activeStepId === 'edit'}><span className="code-line-number">02</span><span>  local: <span className="code-boolean">true</span>,</span></span>
              <span className="code-line" data-demo-active={activeStepId === 'open' || activeStepId === 'format'}><span className="code-line-number">03</span><span>  formatter: <span className="code-string">'offline'</span>,<span className="code-caret" aria-hidden="true" /></span></span>
              <span className="code-line" data-demo-active={previewActive}><span className="code-line-number">04</span><span>  preview: <span className="code-string">'markdown'</span>,</span></span>
              <span className="code-line"><span className="code-line-number">05</span><span>  restoreSession: <span className="code-boolean">true</span>,</span></span>
              <span className="code-line"><span className="code-line-number">06</span><span>  search: {'{'} scope: <span className="code-string">'folder'</span> {'}'},</span></span>
              <span className="code-line"><span className="code-line-number">07</span><span>{'}'})</span></span>
              <span className="code-line"><span className="code-line-number">08</span><span>{' '}</span></span>
              <span className="code-line"><span className="code-line-number">09</span><span>  <span className="code-comment">// 跨文件搜索、离线格式化、实时预览</span></span></span>
              <span className="code-line"><span className="code-line-number">10</span><span>  <span className="code-comment">// 都在本机完成，不依赖云端。</span></span></span>
              <span className="code-line"><span className="code-line-number">11</span><span><span className="code-keyword">const</span> files = <span className="code-keyword">await</span> workspace.<span className="code-function">openFolder</span>()</span></span>
              <span className="code-line"><span className="code-line-number">12</span><span><span className="code-keyword">await</span> files.<span className="code-function">restoreSession</span>()</span></span>
            </code></pre>
            <div className="format-command-demo" data-demo-active={activeStepId === 'format'}>
              <span>⇧ ⌥ F</span><strong>格式化文档</strong>
            </div>
          </div>
          <aside
            className="preview-pane"
            aria-label="Markdown 实时预览"
            data-demo-active={previewActive}
          >
            <span className="preview-k">实时预览</span>
            <h3>本地优先的工作流</h3>
            <p>无需离开工作区，即可完成编写、格式化与预览。</p>
            <ul>
              <li>30+ 语言支持</li>
              <li>14 种离线格式化</li>
              <li>Markdown 实时预览</li>
            </ul>
          </aside>
        </div>
        <div className="status-bar">
          <span className="status-state"><i className="status-dot" aria-hidden="true" />就绪</span>
          <span>行 3，列 24 · TypeScript</span>
        </div>
      </div>
      <ol className="demo-step-list" aria-label="演示步骤">
        {demoSteps.map((item, index) => (
          <li key={item.id} data-active={index === activeStep}>
            <button
              type="button"
              aria-label={item.label}
              aria-pressed={index === activeStep}
              onClick={() => setManualStep(index)}
            >
              <span>{String(index + 1).padStart(2, '0')}</span>
              {item.label}
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
