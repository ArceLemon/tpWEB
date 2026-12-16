'use strict';

/**
 * Stockage en mémoire des cours (suffisant pour le TP :
 * les données sont réinitialisées à chaque redémarrage).
 */
const SEED = [
  { titre: 'Services Web', enseignant: 'Dr. Somda', volumeHoraire: 30, actif: true },
  { titre: 'Bases de données avancées', enseignant: 'Dr. Ouédraogo', volumeHoraire: 36, actif: true },
  { titre: 'Systèmes distribués', enseignant: 'Dr. Sawadogo', volumeHoraire: 24, actif: false },
];

class CoursStore {
  constructor(seed = SEED) {
    this.reset(seed);
  }

  reset(seed = SEED) {
    this.items = new Map();
    this.nextId = 1;
    seed.forEach((c) => this.create(c));
  }

  findAll() {
    return [...this.items.values()];
  }

  findById(id) {
    return this.items.get(id);
  }

  create(data) {
    const cours = { id: this.nextId++, ...data };
    this.items.set(cours.id, cours);
    return cours;
  }

  /** Remplacement complet (PUT). */
  replace(id, data) {
    const cours = { id, ...data };
    this.items.set(id, cours);
    return cours;
  }

  delete(id) {
    return this.items.delete(id);
  }
}

module.exports = { CoursStore, SEED };
