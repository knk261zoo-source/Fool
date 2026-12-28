const PREFIX = 'duren_';
let storageAvailable = true;

function saveData(key, value) {
  try {
    if (value === undefined) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    storageAvailable = false;
  }
}

function loadData(key, defaultValue) {
  try {
    const text = localStorage.getItem(PREFIX + key);
    return text === null ? defaultValue : JSON.parse(text) ?? defaultValue;
  } catch {
    storageAvailable = false;
    return defaultValue;
  }
}
