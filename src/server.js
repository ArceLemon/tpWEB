'use strict';

const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;

createApp().listen(PORT, () => {
  console.log(`API Cours démarrée : http://localhost:${PORT}/api/cours`);
  console.log(`Documentation Swagger : http://localhost:${PORT}/api-docs`);
});
