'use strict';

const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../src/app');
const { CoursStore } = require('../src/store');

const TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
const nouveau = { titre: 'Architecture Logicielle', enseignant: 'Dr. Somda', volumeHoraire: 24, actif: true };

let app, store;
beforeEach(() => {
  store = new CoursStore();
  app = createApp({ store });
});

function assertError(res, status) {
  assert.equal(res.status, status);
  assert.match(res.headers['content-type'], /application\/json/);
  assert.equal(typeof res.body.error, 'string');
  assert.match(res.body.timestamp, TS);
}

describe('Partie 2 – Consommation (POST, GET)', () => {
  test('POST /api/cours crée un cours -> 201 + Location', async () => {
    const res = await request(app).post('/api/cours').send(nouveau);
    assert.equal(res.status, 201);
    assert.deepEqual(res.body, { id: 4, ...nouveau });
    assert.equal(res.headers.location, '/api/cours/4');
  });

  test('GET /api/cours liste les cours -> 200', async () => {
    const res = await request(app).get('/api/cours');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.equal(res.body.length, 3);
    assert.deepEqual(res.body[0], { id: 1, titre: 'Services Web', enseignant: 'Dr. Somda', volumeHoraire: 30, actif: true });
  });

  test('GET /api/cours/1 lit un cours -> 200', async () => {
    const res = await request(app).get('/api/cours/1');
    assert.equal(res.status, 200);
    assert.equal(res.body.titre, 'Services Web');
  });
});

describe('Partie 3 – PUT vs PATCH', () => {
  test('PUT remplace complètement le cours -> 200', async () => {
    const body = { id: 1, titre: 'Services Web Avancés', enseignant: 'Dr. Somda', volumeHoraire: 36, actif: true };
    const res = await request(app).put('/api/cours/1').send(body);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, body);
  });

  test('PUT avec un champ manquant -> 400', async () => {
    const res = await request(app).put('/api/cours/1').send({ titre: 'X', enseignant: 'Y', volumeHoraire: 10 });
    assertError(res, 400);
    assert.ok(res.body.details.some((d) => d.includes("'actif'")));
  });

  test("PUT avec un id de corps différent de l'URI -> 400", async () => {
    const res = await request(app).put('/api/cours/1').send({ id: 2, ...nouveau });
    assertError(res, 400);
  });

  test('PATCH JSON Patch (RFC 6902) ne modifie que les champs ciblés -> 200', async () => {
    const res = await request(app)
      .patch('/api/cours/1')
      .set('Content-Type', 'application/json-patch+json')
      .send(JSON.stringify([
        { op: 'replace', path: '/volumeHoraire', value: 40 },
        { op: 'replace', path: '/actif', value: false },
      ]));
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { id: 1, titre: 'Services Web', enseignant: 'Dr. Somda', volumeHoraire: 40, actif: false });
  });

  test('PATCH JSON Merge Patch (RFC 7396) -> 200', async () => {
    const res = await request(app)
      .patch('/api/cours/1')
      .set('Content-Type', 'application/merge-patch+json')
      .send(JSON.stringify({ titre: 'Services Web & Microservices' }));
    assert.equal(res.status, 200);
    assert.equal(res.body.titre, 'Services Web & Microservices');
    assert.equal(res.body.volumeHoraire, 30);
  });

  test('PATCH avec Content-Type application/json -> 415', async () => {
    const res = await request(app).patch('/api/cours/1').send([{ op: 'replace', path: '/actif', value: false }]);
    assertError(res, 415);
  });

  test('PATCH sur /id interdit -> 400', async () => {
    const res = await request(app)
      .patch('/api/cours/1')
      .set('Content-Type', 'application/json-patch+json')
      .send(JSON.stringify([{ op: 'replace', path: '/id', value: 99 }]));
    assertError(res, 400);
  });

  test('PATCH avec opération mal formée -> 400', async () => {
    const res = await request(app)
      .patch('/api/cours/1')
      .set('Content-Type', 'application/json-patch+json')
      .send(JSON.stringify([{ op: 'replace', path: '/inexistant', value: 1 }]));
    assertError(res, 400);
  });

  test("PATCH : échec d'une opération test -> 409", async () => {
    const res = await request(app)
      .patch('/api/cours/1')
      .set('Content-Type', 'application/json-patch+json')
      .send(JSON.stringify([
        { op: 'test', path: '/volumeHoraire', value: 999 },
        { op: 'replace', path: '/volumeHoraire', value: 40 },
      ]));
    assertError(res, 409);
    assert.equal(store.findById(1).volumeHoraire, 30);
  });

  test('PATCH qui supprime un champ obligatoire -> 400', async () => {
    const res = await request(app)
      .patch('/api/cours/1')
      .set('Content-Type', 'application/json-patch+json')
      .send(JSON.stringify([{ op: 'remove', path: '/titre' }]));
    assertError(res, 400);
    assert.equal(store.findById(1).titre, 'Services Web');
  });
});

describe('Partie 4 – Codes HTTP et erreurs', () => {
  test('Ressource inexistante -> 404 + message JSON standard', async () => {
    const res = await request(app).get('/api/cours/999');
    assertError(res, 404);
    assert.equal(res.body.error, 'Cours non trouvé');
  });

  test('PUT / PATCH / DELETE sur cours inexistant -> 404', async () => {
    assertError(await request(app).put('/api/cours/999').send(nouveau), 404);
    assertError(
      await request(app).patch('/api/cours/999').set('Content-Type', 'application/json-patch+json').send('[]'),
      404
    );
    assertError(await request(app).delete('/api/cours/999'), 404);
  });

  test('JSON invalide -> 400', async () => {
    const res = await request(app)
      .post('/api/cours')
      .set('Content-Type', 'application/json')
      .send('{"titre": "Oups", "enseignant": }');
    assertError(res, 400);
    assert.match(res.body.error, /JSON invalide/);
  });

  test('Suppression réussie -> 204 sans corps, puis 404', async () => {
    const res = await request(app).delete('/api/cours/1');
    assert.equal(res.status, 204);
    assert.equal(res.text, '');
    assertError(await request(app).get('/api/cours/1'), 404);
  });

  test('Identifiant non numérique -> 400', async () => {
    assertError(await request(app).get('/api/cours/abc'), 400);
  });

  test('Route inconnue -> 404 JSON', async () => {
    assertError(await request(app).get('/api/inconnu'), 404);
  });

  test('POST sans Content-Type JSON -> 415', async () => {
    const res = await request(app).post('/api/cours').set('Content-Type', 'text/plain').send('bonjour');
    assertError(res, 415);
  });
});

describe('Partie 5 – Bonus : validation métier', () => {
  for (const vh of [0, -5, 12.5, '30']) {
    test(`volumeHoraire = ${JSON.stringify(vh)} refusé -> 400`, async () => {
      const res = await request(app).post('/api/cours').send({ ...nouveau, volumeHoraire: vh });
      assertError(res, 400);
      assert.ok(res.body.details.some((d) => d.includes('volumeHoraire')));
    });
  }

  test('PATCH volumeHoraire = 0 refusé -> 400, cours inchangé', async () => {
    const res = await request(app)
      .patch('/api/cours/1')
      .set('Content-Type', 'application/json-patch+json')
      .send(JSON.stringify([{ op: 'replace', path: '/volumeHoraire', value: 0 }]));
    assertError(res, 400);
    assert.equal(store.findById(1).volumeHoraire, 30);
  });

  test('Champs obligatoires, types et champs inconnus contrôlés', async () => {
    const res = await request(app).post('/api/cours').send({ titre: '', actif: 'oui', salle: 'A1', id: 7 });
    assertError(res, 400);
    assert.ok(res.body.details.length >= 5);
  });
});

describe('Partie 5 – Bonus : pagination', () => {
  beforeEach(() => {
    for (let i = 1; i <= 22; i++) store.create({ ...nouveau, titre: `Cours ${i}` }); // 25 cours au total
  });

  test('page 2, taille 10 -> 10 éléments + en-têtes', async () => {
    const res = await request(app).get('/api/cours?page=2&size=10');
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 10);
    assert.equal(res.body[0].id, 11);
    assert.equal(res.headers['x-total-count'], '25');
    assert.equal(res.headers['x-total-pages'], '3');
    assert.match(res.headers.link, /page=3>; rel="next"/);
    assert.match(res.headers.link, /page=1>; rel="prev"/);
  });

  test('dernière page partielle', async () => {
    const res = await request(app).get('/api/cours?page=3&size=10');
    assert.equal(res.body.length, 5);
    assert.doesNotMatch(res.headers.link, /rel="next"/);
  });

  test('filtre actif=false', async () => {
    const res = await request(app).get('/api/cours?actif=false');
    assert.equal(res.headers['x-total-count'], '1');
    assert.equal(res.body[0].titre, 'Systèmes distribués');
  });

  test('paramètres invalides -> 400', async () => {
    assertError(await request(app).get('/api/cours?page=0'), 400);
    assertError(await request(app).get('/api/cours?size=500'), 400);
    assertError(await request(app).get('/api/cours?actif=peut-etre'), 400);
  });
});

test('Persistance : les cours sont conservés dans le fichier JSON après redémarrage', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cours-'));
  const file = path.join(dir, 'data', 'cours.json');
  try {
    const avant = new CoursStore(undefined, { file });
    const cree = avant.create({ titre: 'Réseaux', enseignant: 'Dr. Test', volumeHoraire: 20, actif: true });
    avant.replace(1, { ...avant.findById(1), titre: 'Modifié' });
    avant.delete(2);
    avant.delete(cree.id);

    const apres = new CoursStore(undefined, { file });
    assert.deepEqual(apres.findAll(), avant.findAll());
    assert.equal(apres.findById(1).titre, 'Modifié');
    // Un id supprimé n'est jamais réattribué, même après redémarrage.
    assert.equal(apres.create({ titre: 'Nouveau' }).id, cree.id + 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
