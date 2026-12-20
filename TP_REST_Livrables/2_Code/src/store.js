'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Stockage des cours. Si un fichier est fourni, les données y sont enregistrées
 * en JSON à chaque modification et rechargées au démarrage ; sinon (tests),
 * elles restent uniquement en mémoire.
 */
const SEED = [
  { titre: 'Services Web', enseignant: 'Dr. Somda', volumeHoraire: 30, actif: true },
  { titre: 'Bases de données avancées', enseignant: 'Dr. Ouédraogo', volumeHoraire: 36, actif: true },
  { titre: 'Systèmes distribués', enseignant: 'Dr. Sawadogo', volumeHoraire: 24, actif: false },
];

class CoursStore {
  constructor(seed = SEED, { file = null } = {}) {
    this.file = file;
    if (file && fs.existsSync(file)) this.load();
    else this.reset(seed);
  }

  reset(seed = SEED) {
    const items = new Map(seed.map((c, i) => [i + 1, { id: i + 1, ...c }]));
    this.commit(items, items.size + 1);
  }

  /** Recharge les cours depuis le fichier JSON. */
  load() {
    try {
      const { nextId, cours } = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (!Number.isInteger(nextId) || !Array.isArray(cours)) throw new Error("'nextId' ou 'cours' manquant");
      this.items = new Map(cours.map((c) => [c.id, c]));
      this.nextId = nextId;
    } catch (err) {
      throw new Error(`Fichier de données illisible (${this.file}) : ${err.message}`);
    }
  }

  /** Écrit le nouvel état sur le disque, puis seulement l'adopte en mémoire. */
  commit(items, nextId = this.nextId) {
    if (this.file) {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      // Fichier temporaire puis renommage : pas de JSON tronqué en cas d'arrêt brutal.
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ nextId, cours: [...items.values()] }, null, 2));
      fs.renameSync(tmp, this.file);
    }
    this.items = items;
    this.nextId = nextId;
  }

  findAll() {
    return [...this.items.values()];
  }

  findById(id) {
    return this.items.get(id);
  }

  create(data) {
    const cours = { id: this.nextId, ...data };
    this.commit(new Map(this.items).set(cours.id, cours), cours.id + 1);
    return cours;
  }

  /** Remplacement complet (PUT). */
  replace(id, data) {
    const cours = { id, ...data };
    this.commit(new Map(this.items).set(id, cours));
    return cours;
  }

  delete(id) {
    const items = new Map(this.items);
    if (!items.delete(id)) return false;
    this.commit(items);
    return true;
  }
}

module.exports = { CoursStore, SEED };
