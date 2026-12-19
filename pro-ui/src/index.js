// Everything. An app that needs less imports the parts it uses: `pro-ui/numbers`,
// `pro-ui/press`, `pro-ui/time`, `pro-ui/music`, `pro-ui/picture`, `pro-ui/frame`.
import './core/gather.js';
import { awake } from './core/element.js';
export * from './parts/core.js';
export * from './parts/numbers.js';
export * from './parts/press.js';
export * from './parts/time.js';
export * from './parts/music.js';
export * from './parts/picture.js';
export * from './parts/frame.js';
awake(true);
