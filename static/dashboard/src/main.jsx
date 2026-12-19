import { view } from '@forge/bridge';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import './styles.css';
import './map/map.css';

view.theme.enable();
createRoot(document.getElementById('root')).render(<App />);
