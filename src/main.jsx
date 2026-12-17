import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import 'vazirmatn/Vazirmatn-Variable-font-face.css';
import './styles.css';
import './lib/removeLegacyPwa';
import App from './App';
import { StoreProvider } from './lib/store';
import { ToastHost } from './components/ui';

if (location.pathname === '/staff/') {
  const manifest=document.createElement('link');manifest.rel='manifest';manifest.href='/staff/manifest.webmanifest';document.head.append(manifest);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/staff/sw.js',{scope:'/staff/'}).catch(()=>{});
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <StoreProvider>
        <App />
        <ToastHost />
      </StoreProvider>
    </HashRouter>
  </React.StrictMode>
);
