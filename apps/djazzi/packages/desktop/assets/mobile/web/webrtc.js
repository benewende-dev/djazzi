// DJAZZI(24/12/2026): the browser has its own WebRTC; the phone's module asks
// for a native view when it is loaded and stopped the whole app there.
module.exports = {
  get RTCPeerConnection() { return globalThis.RTCPeerConnection; },
  get MediaStream() { return globalThis.MediaStream; },
  get mediaDevices() { return globalThis.navigator?.mediaDevices; },
};
