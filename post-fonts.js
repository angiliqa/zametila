export function initPostFonts() {
  const guide = document.getElementById('font-guide');
  const input = guide.querySelector('#font-preview-input');
  const samples = [...guide.querySelectorAll('[data-font-sample]')];
  const defaults = samples.map(sample => sample.textContent);

  input.addEventListener('input', () => {
    const phrase = input.value.trim();
    samples.forEach((sample, index) => {
      sample.textContent = phrase || defaults[index];
    });
  });

  function checkHeadingFont() {
    if (location.hash !== '#books/fonts') return;
    window.removeEventListener('zametila-route', checkHeadingFont);
    if (!document.fonts) return;
    document.fonts.load('400 24px "Skin Sans Local"', 'Заголовок').then(faces => {
      if (faces.some(face => face.status === 'loaded')) {
        guide.classList.add('has-skin-sans');
        guide.querySelector('#skin-preview-note').textContent = 'Пример в Skin Sans с этого устройства.';
      }
    }).catch(() => { /* Keep the labelled Vela Sans preview. */ });
  }
  window.addEventListener('zametila-route', checkHeadingFont);
  checkHeadingFont();
}
