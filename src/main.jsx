import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import 'vazirmatn/Vazirmatn-font-face.css';
import './styles.css';
import App from './App';
import { StoreProvider } from './lib/store';
import { ToastHost } from "./components/ui";
import ScrollToTopBtn from "./components/ScrollToTopBtn";
import ReloadPrompt from "./components/ReloadPrompt";

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <StoreProvider>
        <App />
        <ToastHost />
        <ScrollToTopBtn />
        <ReloadPrompt />
      </StoreProvider>
    </HashRouter>
  </React.StrictMode>
);
