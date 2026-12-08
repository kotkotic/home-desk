(() => {
  const params = new URLSearchParams(window.location.search);
  const reason = params.get('reason') || 'restricted_page';
  const msgEl = document.getElementById('msg');
  if (msgEl && reason !== 'restricted_page') {
    msgEl.textContent = 'Не удалось запустить Pin Screenshot на этой вкладке.';
  }
  const timer = setTimeout(() => window.close(), 3400);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === 'Enter') {
      clearTimeout(timer);
      window.close();
    }
  });
  window.addEventListener('click', () => {
    clearTimeout(timer);
    window.close();
  });
})();
