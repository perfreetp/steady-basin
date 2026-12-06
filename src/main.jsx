import React from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './styles.css';

registerSW({ immediate: true }); // Workbox 生成的 SW:预缓存应用外壳,断网可打开

createRoot(document.getElementById('root')).render(<App />);
