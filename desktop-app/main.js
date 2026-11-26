const { app, BrowserWindow, Menu, shell, session, desktopCapturer, ipcMain } = require("electron");
const path = require("path");

const APP_URL = process.env.RESENHA_URL || "https://resenha.mooo.com";
let mainWindow = null;

function abrirPickerDeTela(fontes) {
  return new Promise((resolve) => {
    let resolvido = false;
    const picker = new BrowserWindow({
      width: 720, height: 560, resizable: false,
      parent: mainWindow || undefined, modal: !!mainWindow,
      title: "Compartilhar tela", backgroundColor: "#1e1f22", autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "picker-preload.js"),
        contextIsolation: true, nodeIntegration: false,
      },
    });
    picker.setMenuBarVisibility(false);
    picker.loadFile(path.join(__dirname, "picker.html"));

    const onPronto = (e) => {
      if (e.sender !== picker.webContents) return;
      e.sender.send("picker:fontes", fontes.map((f) => ({
        id: f.id, name: f.name, thumbnail: f.thumbnail.toDataURL(),
      })));
    };
    const onEscolha = (e, resultado) => {
      if (e.sender !== picker.webContents) return;
      finalizar(resultado);
    };
    function finalizar(resultado) {
      if (resolvido) return;
      resolvido = true;
      ipcMain.removeListener("picker:pronto", onPronto);
      ipcMain.removeListener("picker:escolha", onEscolha);
      resolve(resultado);
      if (!picker.isDestroyed()) picker.destroy();
    }
    ipcMain.on("picker:pronto", onPronto);
    ipcMain.on("picker:escolha", onEscolha);
    picker.once("closed", () => finalizar(null));
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280, height: 800, minWidth: 900, minHeight: 600,
    icon: path.join(__dirname, "build", "resenha_icon.png"),
    autoHideMenuBar: true, backgroundColor: "#0f0f13",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  mainWindow.loadURL(APP_URL);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(APP_URL)) { shell.openExternal(url); return { action: "deny" }; }
    return { action: "allow" };
  });
  mainWindow.on("closed", () => { mainWindow = null; });
  Menu.setApplicationMenu(null);
}

app.whenReady().then(() => {
  session.defaultSession.setDisplayMediaRequestHandler(async (_req, callback) => {
    try {
      const fontes = await desktopCapturer.getSources({
        types: ["window", "screen"],
        thumbnailSize: { width: 300, height: 200 },
      });
      const escolha = await abrirPickerDeTela(fontes);
      const fonte = escolha && fontes.find((f) => f.id === escolha.id);
      if (!fonte) return callback({});
      callback({ video: fonte, audio: escolha.audio ? "loopback" : undefined });
    } catch (err) {
      console.error("[screen-share]", err);
      callback({});
    }
  });
  createWindow();
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });