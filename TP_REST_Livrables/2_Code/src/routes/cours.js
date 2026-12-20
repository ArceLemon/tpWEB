'use strict';

const express = require('express');
const jsonpatch = require('fast-json-patch');
const { ApiError, badRequest, notFound } = require('../errors');
const { validateCours, pickCours, isPlainObject } = require('../validation');

const JSON_PATCH = 'application/json-patch+json';
const MERGE_PATCH = 'application/merge-patch+json';

/** Convertit et contrôle le paramètre de chemin {id}. */
function parseId(raw) {
  if (!/^[1-9]\d*$/.test(raw)) throw badRequest(`Identifiant invalide : '${raw}' (entier positif attendu)`);
  return Number(raw);
}

/** Lit un entier positif depuis la query string. */
function parsePositiveInt(value, name, def, max) {
  if (value === undefined) return def;
  if (!/^[1-9]\d*$/.test(value)) throw badRequest(`Paramètre '${name}' invalide (entier >= 1 attendu)`);
  const n = Number(value);
  if (max && n > max) throw badRequest(`Paramètre '${name}' trop grand (maximum ${max})`);
  return n;
}

/** Applique un JSON Patch (RFC 6902) sur une copie du cours. */
function applyJsonPatch(cours, ops) {
  if (!Array.isArray(ops) || ops.length === 0)
    throw badRequest('Un document JSON Patch doit être un tableau non vide d\'opérations');

  for (const op of ops) {
    const touches = (p) => typeof p === 'string' && (p === '/id' || p.startsWith('/id/'));
    if (op && op.op !== 'test' && (touches(op.path) || (op.op === 'move' && touches(op.from))))
      throw badRequest("L'identifiant '/id' ne peut pas être modifié");
  }

  // validate() applique le patch sur une copie : le cours stocké n'est jamais modifié en cas d'erreur
  // (atomicité exigée par la RFC 6902 : toutes les opérations réussissent ou aucune n'est appliquée).
  const err = jsonpatch.validate(ops, cours);
  if (err) {
    if (err.name === 'TEST_OPERATION_FAILED')
      throw new ApiError(409, "Échec d'une opération 'test' du JSON Patch : la valeur actuelle ne correspond pas");
    throw badRequest(`Opération JSON Patch invalide : ${String(err.message).split('\n')[0]}`);
  }
  return jsonpatch.applyPatch(cours, ops, false, false).newDocument;
}

/** Applique un JSON Merge Patch (RFC 7396) sur une copie du cours. */
function applyMergePatch(cours, patch) {
  if (!isPlainObject(patch)) throw badRequest('Un JSON Merge Patch doit être un objet JSON');
  if ('id' in patch && patch.id !== cours.id) throw badRequest("L'identifiant 'id' ne peut pas être modifié");
  const result = { ...cours };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete result[k];
    else result[k] = v;
  }
  return result;
}

function coursRouter(store) {
  const router = express.Router();

  /* ---------- Collection /api/cours ---------- */

  // Lister les cours (pagination + filtre facultatif ?actif=true|false)
  router.get('/', (req, res) => {
    const page = parsePositiveInt(req.query.page, 'page', 1);
    const size = parsePositiveInt(req.query.size, 'size', 10, 100);

    let items = store.findAll();
    if (req.query.actif !== undefined) {
      if (!['true', 'false'].includes(req.query.actif))
        throw badRequest("Paramètre 'actif' invalide (true ou false attendu)");
      items = items.filter((c) => c.actif === (req.query.actif === 'true'));
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / size));
    const pageItems = items.slice((page - 1) * size, page * size);

    // Métadonnées de pagination dans les en-têtes : le corps reste un simple tableau de cours.
    const base = `${req.baseUrl}?${req.query.actif !== undefined ? `actif=${req.query.actif}&` : ''}size=${size}&page=`;
    const links = [`<${base}1>; rel="first"`, `<${base}${totalPages}>; rel="last"`];
    if (page > 1) links.push(`<${base}${Math.min(page - 1, totalPages)}>; rel="prev"`);
    if (page < totalPages) links.push(`<${base}${page + 1}>; rel="next"`);

    res.set({
      'X-Total-Count': String(total),
      'X-Total-Pages': String(totalPages),
      'X-Page': String(page),
      'X-Page-Size': String(size),
      Link: links.join(', '),
    });
    res.status(200).json(pageItems);
  });

  // Créer un cours
  router.post('/', (req, res) => {
    if (!req.is('application/json'))
      throw new ApiError(415, "Content-Type non supporté : 'application/json' attendu");
    const errors = validateCours(req.body);
    if (errors.length) throw badRequest('Données du cours invalides', errors);

    const cours = store.create(pickCours(req.body));
    res.status(201).location(`${req.baseUrl}/${cours.id}`).json(cours);
  });

  /* ---------- Élément /api/cours/{id} ---------- */

  // Lire un cours
  router.get('/:id', (req, res) => {
    const cours = store.findById(parseId(req.params.id));
    if (!cours) throw notFound();
    res.status(200).json(cours);
  });

  // Modifier un cours : remplacement complet, tous les champs obligatoires
  router.put('/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (!req.is('application/json'))
      throw new ApiError(415, "Content-Type non supporté : 'application/json' attendu");
    if (!store.findById(id)) throw notFound();

    const errors = validateCours(req.body, { allowId: true });
    if (isPlainObject(req.body) && 'id' in req.body && req.body.id !== id)
      errors.push(`L'id du corps (${JSON.stringify(req.body.id)}) ne correspond pas à l'id de l'URI (${id})`);
    if (errors.length) throw badRequest('Données du cours invalides (PUT exige tous les champs)', errors);

    res.status(200).json(store.replace(id, pickCours(req.body)));
  });

  // Modifier partiellement un cours : JSON Patch (RFC 6902) ou JSON Merge Patch (RFC 7396)
  router.patch('/:id', (req, res) => {
    const id = parseId(req.params.id);
    const type = req.is(JSON_PATCH, MERGE_PATCH);
    if (!type)
      throw new ApiError(
        415,
        `Content-Type non supporté : '${JSON_PATCH}' (RFC 6902) ou '${MERGE_PATCH}' (RFC 7396) attendu`
      );

    const cours = store.findById(id);
    if (!cours) throw notFound();

    const patched = type === JSON_PATCH ? applyJsonPatch(cours, req.body) : applyMergePatch(cours, req.body);

    // Le résultat du patch doit rester un cours valide (règles métier incluses).
    const errors = validateCours(patched, { allowId: true });
    if (errors.length) throw badRequest('Le patch produit un cours invalide', errors);

    res.status(200).json(store.replace(id, pickCours(patched)));
  });

  // Supprimer un cours
  router.delete('/:id', (req, res) => {
    if (!store.delete(parseId(req.params.id))) throw notFound();
    res.status(204).end();
  });

  return router;
}

module.exports = { coursRouter };
