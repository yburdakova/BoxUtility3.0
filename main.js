import { app, BrowserWindow, ipcMain } from 'electron';
import { join } from 'path';
import { existsSync, mkdirSync } from 'fs';
import Store from 'electron-store';

const store = new Store();

app.disableHardwareAcceleration();

function createWindow() {
    const win = new BrowserWindow({
        width: 640,
        height: 800,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
        }
    });

    win.loadFile('index.html');

    const savedData = {
        currentDirectory: store.get('currentDirectory'),
        caseMask: store.get('caseMask'),
        confidentialMask: store.get('confidentialMask'),
        operatorInitials: store.get('operatorInitials'),
        scanType: store.get('scanType')
    };

    console.log('Data file path:', store.path);
    console.log('Loaded saved data:', savedData);

    win.webContents.on('did-finish-load', () => {
        win.webContents.send('load-settings', savedData);
    });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});

function applyMask(mask, number) {
    return mask.replace('N', number);
}

ipcMain.on('save-to-store', (event, { key, value }) => {
    store.set(key, value);
    console.log(`Saved ${key}:`, value);
});

ipcMain.on('create-folders', (event, data) => {
    const { mainNumber, additionalNumbers, addSubFolder, operatorInitials, currentDirectory, scanType, caseNameMask, confidentialsMask } = data;
    const baseDir = join(currentDirectory, `Box${mainNumber}`);

    try {
        if (!existsSync(baseDir)) {
            mkdirSync(baseDir, { recursive: true });
        }

        const subFolders = ['1 Scanned', '2 Finalized', '3 Converted'];
        subFolders.forEach(folder => {
            mkdirSync(join(baseDir, folder), { recursive: true });
        });

        const scanner1Name = operatorInitials ? `Scanner 1 - ${operatorInitials}` : 'Scanner 1';
        const scanner1Dir = join(baseDir, '1 Scanned', scanner1Name);

        let scanner2Dir = null;
        if (scanType === 'double') {
            scanner2Dir = join(baseDir, '1 Scanned', 'Scanner 2');
        }

        mkdirSync(scanner1Dir, { recursive: true });

        if (scanner2Dir) {
            mkdirSync(scanner2Dir, { recursive: true });
        }

        const caseMask = caseNameMask || 'N';
        const confidentialMask = confidentialsMask || 'N-C';

        additionalNumbers.split(',').map(num => num.trim()).forEach(num => {
            const folder1 = join(scanner1Dir, applyMask(caseMask, num));
            mkdirSync(folder1, { recursive: true });

            if (addSubFolder) {
                const confidentialFolder = applyMask(confidentialMask, num);
                const confidentialFolderPath = join(scanner1Dir, confidentialFolder);
                mkdirSync(confidentialFolderPath, { recursive: true });
                if (scanType === 'single') {
                    const blanksConfidentialFolder = join(confidentialFolderPath, '_blanks');
                    mkdirSync(blanksConfidentialFolder, { recursive: true });
                    console.log('Created _blanks folder in confidential folder:', blanksConfidentialFolder);
                }

                if (scanner2Dir) {
                    const folder2 = join(scanner2Dir, applyMask(caseMask, `${num}-2`));
                    mkdirSync(folder2, { recursive: true });

                    const confidentialFolderPath2 = join(scanner2Dir, applyMask(confidentialMask, `${num}-2`));
                    mkdirSync(confidentialFolderPath2, { recursive: true });
                }
            }

            if (scanType === 'single') {
                const blanksFolder1 = join(folder1, '_blanks');
                mkdirSync(blanksFolder1, { recursive: true });
                console.log('Created _blanks folder:', blanksFolder1);
            }

            if (scanner2Dir) {
                const folder2 = join(scanner2Dir, applyMask(caseMask, `${num}-2`));
                mkdirSync(folder2, { recursive: true });

                const confidentialFolderPath2 = join(scanner2Dir, applyMask(confidentialMask, `${num}-2`));
                mkdirSync(confidentialFolderPath2, { recursive: true });
            }
        });

        console.log('Saving data:', {
            currentDirectory,
            caseMask,
            confidentialMask,
            operatorInitials,
            scanType
        });

        store.set('currentDirectory', currentDirectory);
        store.set('caseMask', caseMask);
        store.set('confidentialMask', confidentialMask);
        store.set('operatorInitials', operatorInitials);
        store.set('scanType', scanType);

        event.reply('folders-created', 'Folders created successfully!');
    } catch (error) {
        event.reply('folders-created', `Error: ${error.message}`);
    }
});
