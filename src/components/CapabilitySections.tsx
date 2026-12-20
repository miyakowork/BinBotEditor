import {
  capabilityChapters,
  offlineFormatters,
  supportedLanguages,
  type CapabilityChapter,
} from '../content/site'

function renderCapabilityVisual(id: CapabilityChapter['id']) {
  switch (id) {
    case 'languages':
      return (
        <div className="capability-tags" aria-label="支持的语法语言">
          {supportedLanguages.map((language) => <span key={language}>{language}</span>)}
        </div>
      )
    case 'formatters':
      return (
        <div className="capability-tags" aria-label="支持的离线格式化">
          {offlineFormatters.map((formatter) => <span key={formatter}>{formatter}</span>)}
        </div>
      )
    case 'markdown':
      return (
        <div className="document-outline">
          <div className="document-outline__preview">
            <span>实时预览</span>
            <strong>文档大纲</strong>
            <span>GFM</span>
          </div>
          <span className="document-outline__code">代码块高亮</span>
        </div>
      )
    case 'json':
      return (
        <div className="json-tools">
          {['格式化', '深度解析', '全部折叠', '转义', '压缩复制'].map((tool) => <span key={tool}>{tool}</span>)}
        </div>
      )
    default: {
      const exhaustiveId: never = id
      return exhaustiveId
    }
  }
}

export function CapabilitySections() {
  return (
    <section className="capabilities section" id="capabilities" aria-label="产品能力">
      <header className="section-head">
        <h2 id="capabilities-title">从第一行，到最后一次保存。</h2>
      </header>
      <div className="capability-list">
        {capabilityChapters.map((chapter) => (
          <article className={`capability capability--${chapter.id}`} key={chapter.id}>
            <span className="capability-index">{chapter.index}</span>
            <div className="capability-copy">
              <p className="capability-eyebrow">{chapter.eyebrow}</p>
              <h3>{chapter.title}</h3>
              <p className="capability-description">{chapter.description}</p>
            </div>
            <div className="capability-visual" aria-label={`${chapter.eyebrow}功能示意`}>
              <div className="capability-visual__meta">
                <b>{chapter.metric}</b>
                <span>{chapter.eyebrow}</span>
              </div>
              {renderCapabilityVisual(chapter.id)}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
