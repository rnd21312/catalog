import { RichText } from './ui.jsx'

/* صفحهٔ شرایط — متنش از پنل مدیریت (بخش «صفحه‌ها») ویرایش می‌شود */
export default function Terms({ page }) {
  if (!page) return null
  return (
    <article className="page">
      <h1 className="display">{page.title}</h1>
      {page.updatedAt > 0 && (
        <p className="page__date">
          آخرین به‌روزرسانی: {new Intl.DateTimeFormat('fa-IR', { dateStyle: 'long' }).format(new Date(page.updatedAt))}
        </p>
      )}
      <RichText text={page.body} />
    </article>
  )
}
