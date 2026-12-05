// Online compiler settings. Defaults to the free public Judge0 server, which needs no key.
// To use your own Judge0 server (or Judge0 on RapidAPI), change judge0Url and add headers.
window.JPB_CONFIG = {
  judge0Url: 'https://ce.judge0.com',
  languageId: 62,          // 62 = Java (OpenJDK 13). Use 91 if your server has Java 17.
  headers: {}              // e.g. { 'X-RapidAPI-Key': '...', 'X-RapidAPI-Host': 'judge0-ce.p.rapidapi.com' }
};
