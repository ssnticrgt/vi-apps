// Before anything is painted: the theme that was chosen here, and what Android offers once and early: to install this
try { const k = localStorage.getItem('ll-look'); if (k === 'light' || k === 'dark') document.documentElement.dataset.look = k } catch {}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.offered = e; dispatchEvent(new Event('offered')) })
