import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { watchTextSize } from './jeu/ajuster.ts';
import './style.css';

watchTextSize();
createRoot(document.getElementById('root')!).render(<App />);
