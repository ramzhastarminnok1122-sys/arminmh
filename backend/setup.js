'use strict';
const { validDigest } = require('./common');

// Only the deployment environment can supply the offline setup code. Base64url
// makes it one pasteable line, NOT encrypted. Never log it or send it to the SPA.
const fields = new Set([
  'ADMIN_PHONE', 'OWNER_PHONE', 'ADMIN_PASSWORD_HASH', 'OWNER_PASSWORD_HASH',
  'KAVENEGAR_API_KEY', 'KAVENEGAR_TEMPLATE', 'ZIBAL_MERCHANT', 'APP_ORIGIN'
]);
function deploymentSettings(env) {
  if (!env.EMDAD_SETUP) return env;
  try {
    const code = env.EMDAD_SETUP.trim();
    if (!/^e1\.[\w-]{1,8192}$/.test(code)) throw Error();
    const data = Buffer.from(code.slice(3), 'base64url');
    if (data.toString('base64url') !== code.slice(3)) throw Error();
    const input = JSON.parse(data.toString('utf8'));
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error();
    for (const [key, value] of Object.entries(input)) {
      if (!fields.has(key) || typeof value !== 'string' || !/^[!-~]{1,1024}$/.test(value)) throw Error();
    }
    for (const role of ['admin','owner']) {
      const name = role.toUpperCase();
      if (!/^09\d{9}$/.test(input[`${name}_PHONE`]) || !validDigest(input[`${name}_PASSWORD_HASH`], role)) throw Error();
    }
    if (input.ADMIN_PASSWORD_HASH === input.OWNER_PASSWORD_HASH) throw Error();
    if (input.ZIBAL_MERCHANT && (!input.APP_ORIGIN || input.ZIBAL_MERCHANT === 'zibal')) throw Error();
    if (input.APP_ORIGIN) {
      const url = new URL(input.APP_ORIGIN);
      if (url.protocol !== 'https:' || url.origin !== input.APP_ORIGIN) throw Error();
    }
    // Omitted provider fields keep the site's existing Liara variables.
    const settings = { ...env, ...input };
    delete settings.EMDAD_SETUP;
    return settings;
  } catch {
    // A malformed value must not fall back to the previous accounts or expose
    // fragments of JSON, keys or URLs in hosting logs.
    throw Error('Invalid EMDAD_SETUP. Recreate it with the offline panel-pin.html file.');
  }
}
module.exports = { deploymentSettings };
