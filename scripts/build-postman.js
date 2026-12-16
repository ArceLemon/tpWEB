// Génère postman/TP-REST-Cours.postman_collection.json (format Postman v2.1).
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const errTests = (code) => [
  `pm.test('Statut ${code}', () => pm.response.to.have.status(${code}));`,
  "pm.test('Erreur JSON standard {error, timestamp}', () => {",
  '  const b = pm.response.json();',
  "  pm.expect(b.error).to.be.a('string');",
  '  pm.expect(b.timestamp).to.match(/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}$/);',
  '});',
];

function req(name, method, url, { ct, body, tests = [], description } = {}) {
  const item = {
    name,
    request: {
      method,
      header: ct ? [{ key: 'Content-Type', value: ct }] : [],
      url: { raw: `{{baseUrl}}${url}`, host: ['{{baseUrl}}'], path: url.split('?')[0].split('/').filter(Boolean) },
      description,
    },
    event: [{ listen: 'test', script: { type: 'text/javascript', exec: tests } }],
  };
  const q = url.split('?')[1];
  if (q) item.request.url.query = q.split('&').map((kv) => ({ key: kv.split('=')[0], value: kv.split('=')[1] }));
  if (body !== undefined)
    item.request.body = { mode: 'raw', raw: typeof body === 'string' ? body : JSON.stringify(body, null, 2) };
  return item;
}

const collection = {
  info: {
    name: 'TP REST – API Cours (M1 Services Web)',
    description:
      'Collection de test de l\'API REST de gestion de cours. Lancer le serveur (npm start), puis exécuter la collection dans l\'ordre (Run collection). La variable baseUrl vaut http://localhost:3000.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'baseUrl', value: 'http://localhost:3000' },
    { key: 'coursId', value: '1' },
  ],
  item: [
    {
      name: 'Partie 2 – Consommation',
      item: [
        req('2.1 Créer un cours (POST) → 201', 'POST', '/api/cours', {
          ct: 'application/json',
          body: { titre: 'Architecture Logicielle', enseignant: 'Dr. Somda', volumeHoraire: 24, actif: true },
          tests: [
            "pm.test('Statut 201 Created', () => pm.response.to.have.status(201));",
            "pm.test('En-tête Location présent', () => pm.response.to.have.header('Location'));",
            'const b = pm.response.json();',
            "pm.test('Cours créé avec un id', () => { pm.expect(b.id).to.be.a('number'); pm.expect(b.titre).to.eql('Architecture Logicielle'); });",
            "pm.collectionVariables.set('coursId', b.id);",
          ],
        }),
        req('2.2 Lister les cours (GET) → 200', 'GET', '/api/cours', {
          tests: [
            "pm.test('Statut 200 OK', () => pm.response.to.have.status(200));",
            "pm.test('Le corps est un tableau', () => pm.expect(pm.response.json()).to.be.an('array'));",
            "pm.test('X-Total-Count présent', () => pm.response.to.have.header('X-Total-Count'));",
          ],
        }),
        req('Lire le cours créé (GET) → 200', 'GET', '/api/cours/{{coursId}}', {
          tests: [
            "pm.test('Statut 200 OK', () => pm.response.to.have.status(200));",
            "pm.test('Bon cours', () => pm.expect(pm.response.json().id).to.eql(Number(pm.collectionVariables.get('coursId'))));",
          ],
        }),
      ],
    },
    {
      name: 'Partie 3 – PUT vs PATCH',
      item: [
        req('PUT remplacement complet → 200', 'PUT', '/api/cours/1', {
          ct: 'application/json',
          body: { id: 1, titre: 'Services Web Avancés', enseignant: 'Dr. Somda', volumeHoraire: 36, actif: true },
          tests: [
            "pm.test('Statut 200 OK', () => pm.response.to.have.status(200));",
            "pm.test('Cours entièrement remplacé', () => pm.expect(pm.response.json()).to.eql({ id: 1, titre: 'Services Web Avancés', enseignant: 'Dr. Somda', volumeHoraire: 36, actif: true }));",
          ],
        }),
        req('PUT incomplet (actif manquant) → 400', 'PUT', '/api/cours/1', {
          ct: 'application/json',
          body: { titre: 'Services Web Avancés', enseignant: 'Dr. Somda', volumeHoraire: 36 },
          tests: errTests(400),
        }),
        req('PATCH JSON Patch RFC 6902 → 200', 'PATCH', '/api/cours/1', {
          ct: 'application/json-patch+json',
          body: [
            { op: 'replace', path: '/volumeHoraire', value: 40 },
            { op: 'replace', path: '/actif', value: false },
          ],
          tests: [
            "pm.test('Statut 200 OK', () => pm.response.to.have.status(200));",
            'const b = pm.response.json();',
            "pm.test('Champs ciblés modifiés', () => { pm.expect(b.volumeHoraire).to.eql(40); pm.expect(b.actif).to.eql(false); });",
            "pm.test('Autres champs conservés', () => pm.expect(b.titre).to.eql('Services Web Avancés'));",
          ],
        }),
        req('PATCH JSON Merge Patch RFC 7396 → 200', 'PATCH', '/api/cours/1', {
          ct: 'application/merge-patch+json',
          body: { actif: true },
          tests: [
            "pm.test('Statut 200 OK', () => pm.response.to.have.status(200));",
            "pm.test('actif repassé à true, volumeHoraire conservé', () => { const b = pm.response.json(); pm.expect(b.actif).to.eql(true); pm.expect(b.volumeHoraire).to.eql(40); });",
          ],
        }),
        req('PATCH avec Content-Type application/json → 415', 'PATCH', '/api/cours/1', {
          ct: 'application/json',
          body: [{ op: 'replace', path: '/actif', value: false }],
          tests: errTests(415),
        }),
        req("PATCH 'test' en échec → 409", 'PATCH', '/api/cours/1', {
          ct: 'application/json-patch+json',
          body: [
            { op: 'test', path: '/volumeHoraire', value: 999 },
            { op: 'replace', path: '/volumeHoraire', value: 50 },
          ],
          tests: errTests(409),
        }),
      ],
    },
    {
      name: 'Partie 4 – Codes HTTP et erreurs',
      item: [
        req('Cours inexistant → 404', 'GET', '/api/cours/999', {
          tests: [...errTests(404), "pm.test('Message', () => pm.expect(pm.response.json().error).to.eql('Cours non trouvé'));"],
        }),
        req('JSON invalide → 400', 'POST', '/api/cours', {
          ct: 'application/json',
          body: '{ "titre": "Oups", "enseignant": }',
          tests: errTests(400),
        }),
        req('Identifiant non numérique → 400', 'GET', '/api/cours/abc', { tests: errTests(400) }),
        req('Supprimer le cours créé → 204', 'DELETE', '/api/cours/{{coursId}}', {
          tests: [
            "pm.test('Statut 204 No Content', () => pm.response.to.have.status(204));",
            "pm.test('Corps vide', () => pm.expect(pm.response.text()).to.eql(''));",
          ],
        }),
        req('Supprimer à nouveau → 404', 'DELETE', '/api/cours/{{coursId}}', { tests: errTests(404) }),
      ],
    },
    {
      name: 'Partie 5 – Bonus',
      item: [
        req('Validation : volumeHoraire = 0 → 400', 'POST', '/api/cours', {
          ct: 'application/json',
          body: { titre: 'Cours vide', enseignant: 'Dr. Somda', volumeHoraire: 0, actif: true },
          tests: [...errTests(400), "pm.test('Détail sur volumeHoraire', () => pm.expect(pm.response.json().details.join(' ')).to.include('volumeHoraire'));"],
        }),
        req('Validation : PATCH volumeHoraire = -3 → 400', 'PATCH', '/api/cours/1', {
          ct: 'application/json-patch+json',
          body: [{ op: 'replace', path: '/volumeHoraire', value: -3 }],
          tests: errTests(400),
        }),
        req('Pagination page=1&size=2 → 200', 'GET', '/api/cours?page=1&size=2', {
          tests: [
            "pm.test('Statut 200 OK', () => pm.response.to.have.status(200));",
            "pm.test('Au plus 2 éléments', () => pm.expect(pm.response.json().length).to.be.at.most(2));",
            "pm.test('En-têtes de pagination', () => { pm.response.to.have.header('X-Total-Count'); pm.response.to.have.header('Link'); });",
          ],
        }),
        req('Filtre actif=false → 200', 'GET', '/api/cours?actif=false', {
          tests: [
            "pm.test('Statut 200 OK', () => pm.response.to.have.status(200));",
            "pm.test('Uniquement des cours inactifs', () => pm.response.json().forEach((c) => pm.expect(c.actif).to.eql(false)));",
          ],
        }),
        req('Pagination invalide size=500 → 400', 'GET', '/api/cours?size=500', { tests: errTests(400) }),
      ],
    },
  ],
};

const out = path.join(__dirname, '..', 'postman', 'TP-REST-Cours.postman_collection.json');
fs.writeFileSync(out, JSON.stringify(collection, null, 2) + '\n');
console.log('Collection écrite :', out);
