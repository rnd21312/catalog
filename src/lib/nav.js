/** ناوبری درون‌برنامه‌ای بدون روتر — App به popstate گوش می‌دهد */
export const go = (path) => {
  history.pushState({}, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}
