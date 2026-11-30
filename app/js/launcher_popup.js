window.__HD_STANDALONE_LAUNCHER = true;
window.addEventListener('blur', () => {
  setTimeout(() => {
    if (!document.hasFocus()) window.close();
  }, 160);
});
