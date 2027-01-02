import { createRoot } from 'react-dom/client';
import '@/app/globals.css';
import '@/app/home.css';
import './desktop.css';
import App from './App.jsx';

if (window.localAI?.isElectron && navigator.userAgent.includes('Mac')) {
    document.documentElement.classList.add('desktop-mac');
}

createRoot(document.getElementById('root')).render(<App />);
