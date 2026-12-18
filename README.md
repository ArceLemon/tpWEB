# API REST – Gestion des cours universitaires

TP Services Web, M1 Informatique, Université Joseph Ki-Zerbo (Dr SOMDA).
API REST en **Node.js / Express** : CRUD des cours, PUT vs PATCH (JSON Patch RFC 6902 + JSON Merge Patch RFC 7396), erreurs JSON standard, validation métier et pagination.

➡️ Le compte rendu complet est dans **[rapport/rapport.pdf](rapport/rapport.pdf)** (source LaTeX : `rapport/rapport.tex`).

## Démarrage

Prérequis : Node.js 18 ou plus.

```bash
npm install
npm start
```

- API : http://localhost:3000/api/cours
- Swagger UI : http://localhost:3000/api-docs (contrat brut : `/openapi.json`, source `openapi.yaml`)
- Port modifiable : `PORT=8080 npm start`

## Endpoints

| Action | Méthode | URI | Succès |
|---|---|---|---|
| Lister les cours (`?page=&size=&actif=`) | GET | `/api/cours` | 200 |
| Lire un cours | GET | `/api/cours/{id}` | 200 |
| Créer un cours | POST | `/api/cours` | 201 + `Location` |
| Modifier un cours (complet) | PUT | `/api/cours/{id}` | 200 |
| Modifier partiellement | PATCH | `/api/cours/{id}` | 200 |
| Supprimer un cours | DELETE | `/api/cours/{id}` | 204 |

Erreurs : `{ "error": "Cours non trouvé", "timestamp": "2026-02-20T10:30:00" }` (+ `details` pour la validation).

## Tests

```bash
npm test                         # 31 tests automatisés (node:test + supertest)
bash scripts/demo-curl.sh        # démonstration curl (serveur démarré)
```

**Postman** : *Import* → `postman/TP-REST-Cours.postman_collection.json` → *Run collection* (serveur démarré, 19 requêtes, 44 assertions).
En ligne de commande : `npx newman run postman/TP-REST-Cours.postman_collection.json`.

Les données sont enregistrées dans `data/cours.json` et conservées au redémarrage. Pour revenir aux 3 cours initiaux, arrêter le serveur, supprimer ce fichier, puis relancer.
