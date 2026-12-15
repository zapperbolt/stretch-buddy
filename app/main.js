// Stretch buddy tray app.
// Two windows share one page (../demo/index.html):
//   popup    - hidden, transparent, always-on-top strip at the top centre of the screen. It owns the timer
//              and shows itself (without stealing focus) when a break is due, so the dog drops over any app.
//   settings - a normal window opened from the tray. It edits the same localStorage the popup reads.
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, screen } = require('electron');
const path = require('path');

// Installed: the page ships in resources/page (see "extraResources"). From source: the demo folder.
const PAGE = app.isPackaged
  ? path.join(process.resourcesPath, 'page', 'index.html')
  : path.join(__dirname, '..', 'demo', 'index.html');
const POPUP_W = 540, POPUP_H = 300;

let tray = null, popup = null, settings = null, dogIcon = null; // dogIcon: your dog's face, drawn by the page
let status = { left: null, paused: false, showing: false, next: '' };

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', openSettings);

const webPreferences = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true };

function createPopup(){
  const { workArea } = screen.getPrimaryDisplay();
  popup = new BrowserWindow({
    width: POPUP_W, height: POPUP_H,
    x: Math.round(workArea.x + (workArea.width - POPUP_W) / 2), y: workArea.y,
    show: false, frame: false, transparent: true, resizable: false, movable: false,
    minimizable: false, maximizable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true,
    webPreferences: { ...webPreferences, backgroundThrottling: false }, // keep the timer accurate while hidden
  });
  popup.setAlwaysOnTop(true, 'screen-saver');
  popup.setVisibleOnAllWorkspaces(true);
  popup.loadFile(PAGE, { query: { mode: 'popup' } });
}

function openSettings(){
  if (settings && !settings.isDestroyed()) { settings.show(); settings.focus(); return; }
  settings = new BrowserWindow({
    width: 940, height: 860, minWidth: 420, title: 'Stretch buddy', autoHideMenuBar: true, show: false,
    backgroundColor: '#F7F5F0', webPreferences, ...(dogIcon ? { icon: dogIcon } : {}),
  });
  settings.loadFile(PAGE, { query: { mode: 'settings' } });
  settings.once('ready-to-show', () => { settings.show(); sendStatus(); });
  settings.on('closed', () => { settings = null; });
}

const sendStatus = () => { if (settings && !settings.isDestroyed()) settings.webContents.send('status', status); };
const command = cmd => popup && popup.webContents.send('command', cmd);
const openAtLogin = () => app.getLoginItemSettings(loginArgs()).openAtLogin;
// When run with `npm start` (not packaged), Windows must launch electron.exe with this app's folder.
const loginArgs = () => (app.isPackaged ? {} : { path: process.execPath, args: [app.getAppPath()] });

function buildMenu(){
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Break now', click: () => command('now') },
    { label: status.paused ? 'Resume reminders' : 'Pause reminders', click: () => command(status.paused ? 'resume' : 'pause') },
    { type: 'separator' },
    { label: 'Settings…', click: openSettings },
    { label: 'Start with Windows', type: 'checkbox', checked: openAtLogin(),
      click: item => app.setLoginItemSettings({ openAtLogin: item.checked, ...loginArgs() }) },
    { type: 'separator' },
    { label: 'Quit Stretch buddy', click: () => app.quit() },
  ]));
}
function tooltip(){
  if (status.showing) return 'Stretch buddy: break time';
  if (status.paused) return 'Stretch buddy: paused';
  if (status.left == null) return 'Stretch buddy';
  const m = Math.ceil(status.left / 60);
  return `Stretch buddy: next break in ${status.left < 60 ? status.left + ' s' : m + ' min'}${status.next ? ' (' + status.next + ')' : ''}`;
}

// ----- messages from the page -----
ipcMain.on('show', () => { if (popup) { popup.setIgnoreMouseEvents(true, { forward: true }); popup.showInactive(); } });
ipcMain.on('hide', () => popup && popup.hide());
ipcMain.on('mouse', (_e, overCard) => popup && popup.setIgnoreMouseEvents(!overCard, { forward: true }));
ipcMain.on('command', (_e, cmd) => command(cmd));
ipcMain.on('status', (_e, s) => {
  const pausedChanged = s.paused !== status.paused;
  status = s;
  if (tray) { tray.setToolTip(tooltip()); if (pausedChanged) buildMenu(); }
  sendStatus();
});
ipcMain.on('icon', (_e, dataUrl) => {
  const img = nativeImage.createFromDataURL(dataUrl);
  if (img.isEmpty()) return;
  dogIcon = img;
  if (settings && !settings.isDestroyed()) settings.setIcon(img); // taskbar icon follows your coat too
  if (!tray) {
    tray = new Tray(img);
    tray.on('click', openSettings);
    tray.setToolTip(tooltip());
    buildMenu();
  } else tray.setImage(img);
});

app.whenReady().then(() => {
  createPopup();
  // The page draws the dog's face and sends it back as the tray icon; open settings on the very first run.
  if (!openAtLogin() && process.argv.indexOf('--hidden') === -1) setTimeout(openSettings, 600);
});
app.on('window-all-closed', e => e.preventDefault()); // closing settings keeps the app in the tray
