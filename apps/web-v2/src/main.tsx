import { createRoot } from 'react-dom/client';
import { App, styleVoulu } from './App.tsx';
import { watchTextSize } from './jeu/ajuster.ts';
import { premierStyle } from './styles/charger.ts';
import './css/index.css';

watchTextSize();
// The loading screen of index.html stays until the look is there, its typeface included.
void premierStyle(styleVoulu()).then((there) => {
  if (there) return createRoot(document.getElementById('root')!).render(<App />);
  const wait = document.querySelector('[data-attente]')!;
  wait.textContent = 'La connexion a coupé. Touche pour réessayer. · The connection dropped. Tap to try again.';
  document.body.addEventListener('click', () => location.reload());
});
