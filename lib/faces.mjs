// The pictures an account can have. Whoever has not chosen gets one by their name, always the same.
export const FACES = ['flamingo', 'palm', 'sunset', 'gator', 'shades', 'cassette', 'boat', 'car', 'wave', 'moon', 'cherry', 'bolt', 'cat', 'dolphin', 'disco', 'donut']
export const face = (chosen, name) => FACES.includes(chosen) ? chosen : FACES[[...String(name ?? '')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % FACES.length]
