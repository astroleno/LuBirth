import React from 'react';
import { createRoot } from 'react-dom/client';
import { initializeBrowserLogger } from '../../utils/logger';
import SkySpike from './main';

initializeBrowserLogger(window, import.meta.env.DEV);
const root = createRoot(document.getElementById('root')!);
root.render(<SkySpike />);
if (import.meta.hot) import.meta.hot.dispose(() => root.unmount());
