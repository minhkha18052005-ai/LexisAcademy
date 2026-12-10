import { BookmarkIcon, CheckIcon } from './components/ui/Icons'
import { getContextHelpGuide, getHelpGuidesForRole } from './helpGuides'
import { getRoleLabel, type PortalPage } from './portalFeatures'

type Props = {
  role: string
  contextPage: PortalPage | null
  allowedPages: readonly PortalPage[]
  onNavigate: (page: PortalPage) => void
}

export default function QuickHelp({ role, contextPage, allowedPages, onNavigate }: Props) {
  const guides = getHelpGuidesForRole(role)
  const contextGuide = getContextHelpGuide(role, contextPage)
  const allowed = new Set(allowedPages)
  const visibleGuides = guides.filter((guide) => guide.pages.some((page) => allowed.has(page)))

  function renderGuide(guide: typeof guides[number], highlighted = false) {
    const target = guide.pages.find((page) => allowed.has(page))
    return (
      <article className={`help-guide-card${highlighted ? ' is-contextual' : ''}`} key={guide.title}>
        <div className="help-guide-card-heading">
          <span className="help-guide-icon" aria-hidden="true">{highlighted ? <BookmarkIcon /> : <CheckIcon />}</span>
          <h3>{guide.title}</h3>
        </div>
        <p>{guide.summary}</p>
        <ol>
          {guide.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
        {guide.note && <p className="help-guide-note">{guide.note}</p>}
        {target && (
          <button className="secondary-button" type="button" onClick={() => onNavigate(target)}>
            Mở chức năng <span aria-hidden="true">→</span>
          </button>
        )}
      </article>
    )
  }

  return (
    <section className="quick-help-page" aria-labelledby="quick-help-heading">
      <p className="eyebrow">TRỢ GIÚP THEO VAI TRÒ</p>
      <h2 id="quick-help-heading">Hướng dẫn cho {getRoleLabel(role).toLowerCase()}</h2>
      <p className="quick-help-intro">
        Các bước dưới đây dựa trên chức năng hiện có. Nếu thao tác không xuất hiện, hãy kiểm tra vai trò và quyền được cấp.
      </p>

      {contextPage && !contextGuide && (
        <p className="help-guide-note" role="status">Chưa có hướng dẫn riêng cho mục này; các hướng dẫn theo vai trò vẫn ở bên dưới.</p>
      )}
      {contextGuide && (
        <div className="help-context-section">
          <div className="section-heading">
            <div><p className="eyebrow">ĐANG XEM</p><h3>Hướng dẫn liên quan đến chức năng vừa mở</h3></div>
          </div>
          {renderGuide(contextGuide, true)}
        </div>
      )}

      <div className="section-heading help-guides-heading">
        <div><p className="eyebrow">QUY TRÌNH THƯỜNG DÙNG</p><h3>Các hướng dẫn khác</h3></div>
        <span className="feature-count">{visibleGuides.length} hướng dẫn</span>
      </div>
      <div className="help-guide-grid">
        {visibleGuides
          .filter((guide) => guide !== contextGuide)
          .map((guide) => renderGuide(guide))}
      </div>
    </section>
  )
}
