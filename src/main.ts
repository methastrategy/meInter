import './styles/tokens.css';
import './styles/layout.css';
import './styles/controls.css';
import './styles/desktop-stage.css';
import './editor/canvas-stage.css';

import { createMeInterApp } from './index.js';

const appEl = document.getElementById('app') || document.body;
createMeInterApp(appEl);
