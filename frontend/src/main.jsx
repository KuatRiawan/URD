import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.jsx';
import { ErrorBoundary } from './components/feedback/ErrorBoundary.jsx';
import './styles/index.css';

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>
  );
}

if (import.meta.env.PROD && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
