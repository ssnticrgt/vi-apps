// An announcement as it will be in the game, while it is written.
const f = document.querySelector('form[data-do=announce]')
const paint = () => { for (const [k, no] of [['title', 'Title'], ['body', 'Text']]) document.querySelector(`.toast-game [data-v=${k}]`).textContent = f.elements[k].value.trim() || no }
f.addEventListener('input', paint); paint()
