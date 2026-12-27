const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("jusmonitorDesktop", {
  isDesktopApp: true,
  platform: process.platform,
  readOnlySafeMode: true,
});
