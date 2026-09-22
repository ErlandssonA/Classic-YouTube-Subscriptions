const DEFAULTS = {
  hideMostRelevant: true,
  hideShorts: true,
  hideExploreTopics: true,
  hideIndividualShorts: true,
};

const IDS = Object.keys(DEFAULTS);

function readForm() {
  const next = {};
  for (const id of IDS) {
    const el = document.getElementById(id);
    next[id] = !!(el && el.checked);
  }
  return next;
}

function writeForm(values) {
  for (const id of IDS) {
    const el = document.getElementById(id);
    if (el) el.checked = !!values[id];
  }
}

chrome.storage.sync.get(DEFAULTS, (stored) => {
  writeForm({ ...DEFAULTS, ...stored });
});

document.getElementById("settings").addEventListener("change", () => {
  chrome.storage.sync.set(readForm());
});
