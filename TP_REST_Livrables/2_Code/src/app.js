'use strict';

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yaml');
const { CoursStore } = require('./store');
const { coursRouter } = require('./routes/cours');
const { errorBody } = require('./errors');

function createApp({ store = new CoursStore() } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('json spaces', 2);

  // Parse les corps JSON, JSON Patch et JSON Merge Patch.
  app.use(
    express.json({
      type: ['application/json', 'application/json-patch+json', 'application/merge-patch+json'],
      strict: false,
      limit: '100kb',
    })
  );

  // Documentation OpenAPI / Swagger UI
  const spec = YAML.parse(fs.readFileSync(path.join(__dirname, '..', 'openapi.yaml'), 'utf8'));
  app.get('/openapi.json', (req, res) => res.json(spec));
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(spec, { customSiteTitle: 'API Cours – Swagger' }));

  app.get('/', (req, res) => res.redirect('/api-docs'));

  app.use('/api/cours', coursRouter(store));

  // Route inconnue -> 404 au format d'erreur standard
  app.use((req, res) => {
    res.status(404).json(errorBody(`Ressource introuvable : ${req.method} ${req.originalUrl}`));
  });

  // Gestionnaire d'erreurs centralisé
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json(errorBody('JSON invalide : le corps de la requête est mal formé'));
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json(errorBody('Corps de requête trop volumineux'));
    }
    if (err.status && err.status < 500) {
      return res.status(err.status).json(errorBody(err.message, err.details));
    }
    console.error(err);
    return res.status(500).json(errorBody('Erreur interne du serveur'));
  });

  return app;
}

module.exports = { createApp };
