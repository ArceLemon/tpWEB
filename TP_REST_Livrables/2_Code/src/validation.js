'use strict';

const CHAMPS = ['titre', 'enseignant', 'volumeHoraire', 'actif'];

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

/**
 * Valide la représentation complète d'un cours (POST, PUT, et résultat d'un PATCH).
 * Retourne la liste des erreurs (vide si le cours est valide).
 *
 * Règles :
 *  - tous les champs métier sont obligatoires (PUT = remplacement complet) ;
 *  - titre, enseignant : chaînes non vides (200 caractères max) ;
 *  - volumeHoraire : entier strictement positif (validation métier du bonus) ;
 *  - actif : booléen ;
 *  - aucun champ inconnu n'est accepté.
 */
function validateCours(body, { allowId = false } = {}) {
  if (!isPlainObject(body)) return ['Le corps de la requête doit être un objet JSON'];

  const errors = [];

  for (const key of Object.keys(body)) {
    if (key === 'id' && allowId) continue;
    if (key === 'id') errors.push("Le champ 'id' est attribué par le serveur et ne doit pas être fourni");
    else if (!CHAMPS.includes(key)) errors.push(`Champ inconnu : '${key}'`);
  }

  for (const champ of CHAMPS) {
    if (!(champ in body)) errors.push(`Le champ '${champ}' est obligatoire`);
  }

  if ('titre' in body && !isNonEmptyString(body.titre))
    errors.push("'titre' doit être une chaîne non vide");
  if ('titre' in body && typeof body.titre === 'string' && body.titre.length > 200)
    errors.push("'titre' ne doit pas dépasser 200 caractères");
  if ('enseignant' in body && !isNonEmptyString(body.enseignant))
    errors.push("'enseignant' doit être une chaîne non vide");
  if ('enseignant' in body && typeof body.enseignant === 'string' && body.enseignant.length > 200)
    errors.push("'enseignant' ne doit pas dépasser 200 caractères");
  if ('volumeHoraire' in body && !(Number.isInteger(body.volumeHoraire) && body.volumeHoraire > 0))
    errors.push("'volumeHoraire' doit être un entier strictement positif (> 0)");
  if ('actif' in body && typeof body.actif !== 'boolean')
    errors.push("'actif' doit être un booléen (true/false)");

  return errors;
}

/** Ne conserve que les champs métier, dans un ordre stable. */
function pickCours(body) {
  return {
    titre: body.titre.trim(),
    enseignant: body.enseignant.trim(),
    volumeHoraire: body.volumeHoraire,
    actif: body.actif,
  };
}

module.exports = { validateCours, pickCours, CHAMPS, isPlainObject };
