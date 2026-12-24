// DJAZZI(24/12/2026): a browser has no photo library, and the module stops
// the whole app when it is loaded there. Permission is simply not given.
const refused = async () => ({ granted: false, status: 'denied', canAskAgain: false, expires: 'never' });
const unavailable = async () => { throw new Error('Saving to Photos is not available in the browser.'); };
module.exports = { requestPermissionsAsync: refused, saveToLibraryAsync: unavailable, Asset: { create: unavailable } };
