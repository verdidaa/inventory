const { app, BrowserWindow, dialog, shell } = require('electron');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');

let serverProcess = null;
let appUrl = null;

function ensureDir(directory) {
    fs.mkdirSync(directory, { recursive: true });
}

function prepareRuntimePaths() {
    const userData = app.getPath('userData');
    const storagePath = path.join(userData, 'storage');

    [
        storagePath,
        path.join(storagePath, 'app'),
        path.join(storagePath, 'framework'),
        path.join(storagePath, 'framework', 'cache'),
        path.join(storagePath, 'framework', 'sessions'),
        path.join(storagePath, 'framework', 'testing'),
        path.join(storagePath, 'framework', 'views'),
        path.join(storagePath, 'logs'),
    ].forEach(ensureDir);

    return {
        userData,
        storagePath,
        databasePath: path.join(userData, 'inventory.sqlite'),
    };
}

function findPhpExecutable() {
    const resourcePhp = app.isPackaged ? path.join(process.resourcesPath, 'php', 'php.exe') : null;
    const candidates = [
        resourcePhp,
        process.env.PHP_BINARY,
        'C:\\xampp\\php\\php.exe',
        'php.exe',
        'php',
    ].filter(Boolean);

    for (const candidate of candidates) {
        const exists = path.isAbsolute(candidate) ? fs.existsSync(candidate) : true;

        if (!exists) {
            continue;
        }

        const result = spawnSync(candidate, ['-v'], { windowsHide: true, stdio: 'ignore' });

        if (result.status === 0) {
            return candidate;
        }
    }

    return null;
}

function getLaravelRoot() {
    return app.getAppPath();
}

function buildLaravelEnv(port, paths) {
    return {
        ...process.env,
        APP_NAME: 'Inventory System',
        APP_ENV: 'production',
        APP_DEBUG: 'false',
        APP_URL: `http://127.0.0.1:${port}`,
        APP_STORAGE_PATH: paths.storagePath,
        DB_CONNECTION: 'sqlite',
        DB_DATABASE: paths.databasePath,
        SESSION_DRIVER: 'file',
        CACHE_STORE: 'file',
        QUEUE_CONNECTION: 'sync',
        LOG_CHANNEL: 'single',
        MAIL_MAILER: 'log',
    };
}

function findOpenPort(startAt = 18750) {
    return new Promise((resolve, reject) => {
        function tryPort(port) {
            const server = net.createServer();
            server.unref();
            server.on('error', () => tryPort(port + 1));
            server.listen({ host: '127.0.0.1', port }, () => {
                server.close(() => resolve(port));
            });
        }

        try {
            tryPort(startAt);
        } catch (error) {
            reject(error);
        }
    });
}

function runArtisan(php, args, env) {
    const result = spawnSync(php, ['artisan', ...args], {
        cwd: getLaravelRoot(),
        env,
        encoding: 'utf8',
        windowsHide: true,
    });

    if (result.status !== 0) {
        throw new Error(result.stderr || result.stdout || `php artisan ${args.join(' ')} failed.`);
    }
}

function waitForServer(url, timeoutMs = 30000) {
    const startedAt = Date.now();

    return new Promise((resolve, reject) => {
        function check() {
            const request = http.get(url, (response) => {
                response.resume();
                resolve();
            });

            request.on('error', () => {
                if (Date.now() - startedAt > timeoutMs) {
                    reject(new Error('The local Laravel server did not start in time.'));
                    return;
                }

                setTimeout(check, 350);
            });

            request.setTimeout(1000, () => request.destroy());
        }

        check();
    });
}

async function startLaravel() {
    const php = findPhpExecutable();

    if (!php) {
        throw new Error('PHP was not found. Rebuild the installer with the bundled PHP runtime or install PHP 8.2+.');
    }

    const paths = prepareRuntimePaths();
    const port = await findOpenPort(Number(process.env.INVENTORY_PORT || 18750));
    const env = buildLaravelEnv(port, paths);

    runArtisan(php, ['migrate', '--force', '--no-interaction'], env);

    serverProcess = spawn(php, ['artisan', 'serve', '--host=127.0.0.1', `--port=${port}`], {
        cwd: getLaravelRoot(),
        env,
        windowsHide: true,
        stdio: 'ignore',
    });

    appUrl = `http://127.0.0.1:${port}`;
    await waitForServer(appUrl);

    return appUrl;
}

function createWindow(url) {
    const window = new BrowserWindow({
        width: 1360,
        height: 860,
        minWidth: 1040,
        minHeight: 700,
        title: 'Inventory System',
        backgroundColor: '#f5f7fb',
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    window.loadURL(url);
    window.webContents.setWindowOpenHandler(({ url: externalUrl }) => {
        shell.openExternal(externalUrl);
        return { action: 'deny' };
    });
}

app.whenReady().then(async () => {
    try {
        const url = await startLaravel();
        createWindow(url);
    } catch (error) {
        dialog.showErrorBox('Inventory System failed to start', error.message);
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && appUrl) {
        createWindow(appUrl);
    }
});

app.on('before-quit', () => {
    if (serverProcess && !serverProcess.killed) {
        serverProcess.kill();
    }
});
