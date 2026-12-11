let cachedDataset = null;
let inflightPromise = null;

export async function loadIplMiniGamesData() {
  if (cachedDataset) return cachedDataset;
  if (!inflightPromise) {
    inflightPromise = fetch('/data/ipl-mini-games.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => {
        cachedDataset = json;
        return json;
      })
      .finally(() => {
        inflightPromise = null;
      });
  }
  return inflightPromise;
}

