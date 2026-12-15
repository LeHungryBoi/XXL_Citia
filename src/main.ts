import { AppController } from './ui/AppController';

function boot(): void {
  const app = new AppController();
  app.init();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
