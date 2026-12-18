import './styles.css';
import { BounceApp } from './app';

const root = document.getElementById('app');
if (!root) {
  throw new Error('Root #app container not found.');
}

const app = new BounceApp(root);

if (import.meta.env.PROD && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (!navigator.onLine) return;
    void navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker failure should not block gameplay
    });
  });
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    app.dispose();
  });
}
