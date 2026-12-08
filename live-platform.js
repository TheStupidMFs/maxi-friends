(() => {
  document.querySelectorAll('[data-live-tab]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-live-tab]').forEach(item => item.classList.toggle('active', item === button));
    document.querySelectorAll('[data-live-panel]').forEach(panel => panel.classList.toggle('active', panel.dataset.livePanel === button.dataset.liveTab));
  }));
})();
