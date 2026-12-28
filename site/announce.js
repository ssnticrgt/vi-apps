// The links and the app of an announcement in its preview. The rest is app.js.
const f = document.querySelector('.editor form'), to = document.querySelector('[data-v=links]')
const paint = () => to.replaceChildren(...[f.elements.app.value && f.elements.app.selectedOptions[0].text, ...[0, 1, 2, 3].map(i => f.elements['label' + i].value.trim() || f.elements['url' + i].value.trim().replace(/^https:\/\/(www\.)?/, '').split('/')[0])].filter(Boolean).map(t => Object.assign(document.createElement('li'), { textContent: t })))
f.addEventListener('input', paint); paint()
