import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { installGasApi } from './utils/gasApi';

installGasApi();

createRoot(document.getElementById('root')!).render(<App />);
