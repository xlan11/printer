const fs = require('fs');
const path = require('path');

const SECRET_KEYS = ['accessToken', 'clientSecret'];

const DEFAULTS = {
  shop: '',
  accessToken: '',
  clientId: '',
  clientSecret: '',
  slipPrinter: '',
  labelPrinter: '',
  slipPaper: 'Letter',
  labelWidthMm: 101.6,
  labelHeightMm: 152.4,
  slipFooter: 'Thank you for your order!',
  watchEnabled: false,
  watchFolder: '',
  watchPattern: 'label',
};

// safeStorage is passed in so this module stays testable without Electron.
function createSettingsStore(dir, safeStorage) {
  const file = path.join(dir, 'settings.json');
  const canEncrypt = () => safeStorage && safeStorage.isEncryptionAvailable();

  function load() {
    let raw = {};
    try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first run */ }
    const out = { ...DEFAULTS, ...raw };
    for (const k of SECRET_KEYS) {
      const enc = raw[`${k}Enc`];
      if (enc && canEncrypt()) {
        try { out[k] = safeStorage.decryptString(Buffer.from(enc, 'base64')); } catch { out[k] = ''; }
      }
      delete out[`${k}Enc`];
    }
    return out;
  }

  function save(next) {
    const merged = { ...load(), ...next };
    const disk = { ...merged };
    for (const k of SECRET_KEYS) {
      if (merged[k] && canEncrypt()) {
        disk[`${k}Enc`] = safeStorage.encryptString(merged[k]).toString('base64');
        delete disk[k];
      }
    }
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(disk, null, 2));
    return merged;
  }

  return { load, save };
}

module.exports = { createSettingsStore, DEFAULTS };
