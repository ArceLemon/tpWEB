'use strict';

const path = require('node:path');
const { createApp } = require('./app');
const { CoursStore, SEED } = require('./store');

const PORT = Number(process.env.PORT) || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'cours.json');

const store = new CoursStore(SEED, { file: DATA_FILE });

createApp({ store }).listen(PORT, () => {
  console.log(`API Cours démarrée : http://localhost:${PORT}/api/cours`);
  console.log(`Documentation Swagger : http://localhost:${PORT}/api-docs`);
  console.log(`Données enregistrées dans : ${DATA_FILE}`);
});
