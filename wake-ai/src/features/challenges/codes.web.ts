import { prepareZXingModule } from 'barcode-detector';

// expo-camera falls back to this decoder where the browser has none. Served from our own site, not from a CDN.
prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? `/zxing/${path}` : prefix + path) } });
