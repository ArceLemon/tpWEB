# TP – Conception et utilisation d'un service REST

**Université Joseph Ki-Zerbo – M1 Informatique – Services Web**\
**Enseignant :** Dr SOMDA\
**Étudiants :**\
BANHORO Basséri Arcélia — Matricule : N00124720232\
TANOU Ahmadou Nouridine — Matricule : N01551120231\
**Date :** décembre 2026

---

## Sommaire

1. [Présentation et choix techniques](#1-présentation-et-choix-techniques)
2. [Partie 1 – Modélisation REST](#2-partie-1--modélisation-rest)
3. [Partie 2 – Consommation de l'API](#3-partie-2--consommation-de-lapi)
4. [Partie 3 – Mise à jour : PUT vs PATCH](#4-partie-3--mise-à-jour--put-vs-patch)
5. [Partie 4 – Codes HTTP et erreurs](#5-partie-4--codes-http-et-erreurs)
6. [Partie 5 – Bonus : validation métier et pagination](#6-partie-5--bonus--validation-métier-et-pagination)
7. [Tests et validation](#7-tests-et-validation)
8. [Conclusion](#8-conclusion)
9. [Annexe – Installation et structure du projet](#annexe--installation-et-structure-du-projet)

---

## 1. Présentation et choix techniques

L'objectif est de concevoir puis d'utiliser une **API REST de gestion de cours universitaires**. La ressource manipulée est le *cours* :

```json
{ "id": 1, "titre": "Services Web", "enseignant": "Dr. Somda", "volumeHoraire": 30, "actif": true }
```

| Élément | Choix | Raison |
|---|---|---|
| Serveur | **Node.js + Express 5** (outil proposé dans le sujet) | Léger, démarrage immédiat, gestion native des erreurs dans les routes |
| Format d'échange | **JSON** (`application/json`) | Format standard du Web, lisible par l'humain |
| PATCH | **JSON Patch – RFC 6902** (`fast-json-patch`) + **JSON Merge Patch – RFC 7396** | Le sujet impose la RFC 6902 ; la RFC 7396 est ajoutée pour comparaison |
| Documentation | **OpenAPI 3 / Swagger UI** (`/api-docs`) | Contrat d'interface lisible et testable depuis le navigateur |
| Persistance | Fichier JSON (`data/cours.json`) avec 3 cours initiaux | Données conservées au redémarrage ; aucune base à installer |
| Tests | `node:test` + `supertest`, collection **Postman**, script **curl** | Les trois outils de test demandés par le sujet |

**Architecture du code** (séparation des responsabilités) :

```
src/
├── server.js          démarrage HTTP (port 3000)
├── app.js             configuration Express, Swagger, 404, gestionnaire d'erreurs centralisé
├── routes/cours.js    contrôleur REST : un handler par couple (verbe, URI)
├── validation.js      règles de validation (champs obligatoires, types, volumeHoraire > 0)
├── store.js           stockage dans un fichier JSON (couche d'accès aux données)
└── errors.js          format d'erreur standard { error, timestamp }
```

---

## 2. Partie 1 – Modélisation REST

### 2.1 Identification des ressources

| Ressource | Type | URI | Représentation |
|---|---|---|---|
| Ensemble des cours | Collection | `/api/cours` | Tableau JSON de cours |
| Un cours donné | Élément (document) | `/api/cours/{id}` | Objet JSON d'un cours |

Le *cours* est la seule ressource métier du sujet. Il est identifié de façon unique par son `id`, attribué par le serveur. L'enseignant est ici un simple attribut texte. Dans une version plus complète, il deviendrait une ressource à part entière (`/api/enseignants/{id}`) avec une sous-ressource `/api/enseignants/{id}/cours`.

### 2.2 Tableau complété (livrable)

| Action | Méthode | URI | Corps de la requête | Succès | Erreurs possibles |
|---|---|---|---|---|---|
| Lister les cours | **GET** | `/api/cours` | — | 200 OK | 400 (paramètre de pagination invalide) |
| Lire un cours | **GET** | `/api/cours/{id}` | — | 200 OK | 400 (id invalide), 404 |
| Créer un cours | **POST** | `/api/cours` | Cours sans `id` (`application/json`) | **201 Created** + en-tête `Location` | 400, 415 |
| Modifier un cours | **PUT** | `/api/cours/{id}` | Cours **complet** (`application/json`) | 200 OK | 400, 404, 415 |
| Modifier partiellement | **PATCH** | `/api/cours/{id}` | JSON Patch (`application/json-patch+json`) | 200 OK | 400, 404, 409, 415 |
| Supprimer un cours | **DELETE** | `/api/cours/{id}` | — | **204 No Content** | 400, 404 |

<figure><img src="docs/captures/01-swagger-routes.png" alt="Les 6 routes du tableau, exposées par l'API (Swagger UI, http://localhost:3000/api-docs)"><figcaption>Capture 1 – Les 6 routes du tableau, exposées par l'API (Swagger UI, http://localhost:3000/api-docs)</figcaption></figure>

### 2.3 Justification des choix REST

1. **Les URI désignent des ressources, pas des actions.** On utilise des noms (`/api/cours`) et jamais des verbes (`/api/creerCours`, `/api/supprimerCours?id=1`). L'action est portée par **le verbe HTTP**. Une même URI (`/api/cours/1`) sert donc à lire, remplacer, modifier et supprimer.
2. **Collection et élément.** `/api/cours` désigne la collection, `/api/cours/{id}` un élément. Le nom de collection est au pluriel (« cours » est invariable en français). La hiérarchie de l'URI reflète la relation d'appartenance.
3. **Préfixe `/api`.** Il sépare l'API des autres contenus du serveur (ici la documentation `/api-docs`). On pourrait aussi y ajouter une version (`/api/v1/cours`) pour faire évoluer le contrat sans casser les clients existants.
4. **Sémantique des verbes HTTP (RFC 9110)** :

   | Verbe | Sûr (sans effet de bord) | Idempotent | Usage ici |
   |---|---|---|---|
   | GET | Oui | Oui | Lecture |
   | POST | Non | **Non** : deux appels créent deux cours | Création (c'est le serveur qui choisit l'`id`) |
   | PUT | Non | **Oui** : renvoyer la même requête donne le même état | Remplacement complet |
   | PATCH | Non | Non garanti (dépend des opérations) | Modification partielle |
   | DELETE | Non | Oui : l'état final est le même (le cours n'existe plus) | Suppression |

   POST sert à la création parce que le client ne connaît pas encore l'identifiant. Pour la même raison, PUT sur un `id` inexistant renvoie **404** au lieu de créer le cours (pas d'« upsert ») : on évite qu'un client choisisse lui-même les identifiants.
5. **Sans état (stateless).** Chaque requête contient tout ce qu'il faut pour la traiter (URI, verbe, en-têtes, corps). Le serveur ne garde aucune session client.
6. **Négociation du format.** Le `Content-Type` indique le format du corps. PATCH exige `application/json-patch+json`, car un tableau d'opérations n'est pas une représentation de cours. Un type non supporté est refusé avec **415 Unsupported Media Type**.
7. **Hypermédia minimal.** Après une création, l'en-tête `Location: /api/cours/{id}` donne l'URI de la nouvelle ressource. La pagination fournit des liens `Link` (first/prev/next/last).
8. **Codes HTTP précis et erreurs uniformes.** Chaque situation renvoie le code adapté (voir Partie 4). Toutes les erreurs ont le même corps JSON `{ "error", "timestamp" }`, ce qui simplifie le travail des clients.

---

## 3. Partie 2 – Consommation de l'API

Les échanges ci-dessous sont des **sorties réelles** du script `scripts/demo-curl.sh`, exécuté sur le serveur (sortie complète dans `docs/demo-curl-output.txt`).

### 3.1 Création d'un cours (POST) → 201 Created

```http
POST /api/cours
Content-Type: application/json

{"titre":"Architecture Logicielle","enseignant":"Dr. Somda","volumeHoraire":24,"actif":true}
```

```http
HTTP/1.1 201 Created
Location: /api/cours/4
Content-Type: application/json; charset=utf-8

{
  "id": 4,
  "titre": "Architecture Logicielle",
  "enseignant": "Dr. Somda",
  "volumeHoraire": 24,
  "actif": true
}
```

✔ Code obtenu : **201 Created**. Le serveur attribue l'`id` 4 et indique l'URI de la ressource créée dans `Location`.

<figure><img src="docs/captures/03-post-201.png" alt="POST /api/cours dans Swagger : réponse 201 Created"><figcaption>Capture 2 – POST /api/cours dans Swagger : réponse 201 Created</figcaption></figure>

### 3.2 Consultation (GET) → 200 OK

```http
GET /api/cours
```

```http
HTTP/1.1 200 OK
X-Total-Count: 4
X-Total-Pages: 1
Link: </api/cours?size=10&page=1>; rel="first", </api/cours?size=10&page=1>; rel="last"
Content-Type: application/json; charset=utf-8

[
  { "id": 1, "titre": "Services Web", "enseignant": "Dr. Somda", "volumeHoraire": 30, "actif": true },
  { "id": 2, "titre": "Bases de données avancées", "enseignant": "Dr. Ouédraogo", "volumeHoraire": 36, "actif": true },
  { "id": 3, "titre": "Systèmes distribués", "enseignant": "Dr. Sawadogo", "volumeHoraire": 24, "actif": false },
  { "id": 4, "titre": "Architecture Logicielle", "enseignant": "Dr. Somda", "volumeHoraire": 24, "actif": true }
]
```

✔ Code obtenu : **200 OK**. Le cours créé en 3.1 apparaît bien dans la liste.

<figure><img src="docs/captures/04-get-liste-200.png" alt="GET /api/cours dans Swagger : réponse 200 OK, le cours n° 4 créé juste avant est présent"><figcaption>Capture 3 – GET /api/cours dans Swagger : réponse 200 OK, le cours n° 4 créé juste avant est présent</figcaption></figure>

<figure><img src="docs/captures/02-navigateur-get.png" alt="GET /api/cours ouvert directement dans le navigateur (au démarrage du serveur : les 3 cours initiaux)"><figcaption>Capture 4 – GET /api/cours ouvert directement dans le navigateur (au démarrage du serveur : les 3 cours initiaux)</figcaption></figure>

Lecture d'un seul cours : `GET /api/cours/1` → **200 OK** avec l'objet du cours n° 1.

---

## 4. Partie 3 – Mise à jour : PUT vs PATCH

### 4.1 PUT – remplacement complet

```http
PUT /api/cours/1
Content-Type: application/json

{"id":1,"titre":"Services Web Avancés","enseignant":"Dr. Somda","volumeHoraire":36,"actif":true}
```

```http
HTTP/1.1 200 OK

{ "id": 1, "titre": "Services Web Avancés", "enseignant": "Dr. Somda", "volumeHoraire": 36, "actif": true }
```

**Tous les champs doivent être fournis.** PUT envoie la *nouvelle représentation complète* de la ressource. Un champ absent ne signifie pas « inchangé » : la requête est incomplète et elle est refusée.

```http
PUT /api/cours/1
Content-Type: application/json

{"titre":"Services Web Avancés","enseignant":"Dr. Somda","volumeHoraire":36}
```

```http
HTTP/1.1 400 Bad Request

{
  "error": "Données du cours invalides (PUT exige tous les champs)",
  "timestamp": "2026-12-16T15:40:05",
  "details": [ "Le champ 'actif' est obligatoire" ]
}
```

<figure><img src="docs/captures/05-put-200.png" alt="PUT /api/cours/1 avec tous les champs : 200 OK"><figcaption>Capture 5 – PUT /api/cours/1 avec tous les champs : 200 OK</figcaption></figure>

<figure><img src="docs/captures/06-put-incomplet-400.png" alt="PUT /api/cours/1 sans le champ « actif » : 400 Bad Request"><figcaption>Capture 6 – PUT /api/cours/1 sans le champ « actif » : 400 Bad Request</figcaption></figure>

L'`id` est facultatif dans le corps. S'il est présent, il doit être égal à celui de l'URI, sinon le serveur renvoie 400 : l'URI reste la seule référence de l'identité de la ressource.

### 4.2 PATCH – JSON Patch (RFC 6902)

```http
PATCH /api/cours/1
Content-Type: application/json-patch+json

[
  { "op": "replace", "path": "/volumeHoraire", "value": 40 },
  { "op": "replace", "path": "/actif", "value": false }
]
```

```http
HTTP/1.1 200 OK

{ "id": 1, "titre": "Services Web Avancés", "enseignant": "Dr. Somda", "volumeHoraire": 40, "actif": false }
```

✔ **Modification partielle uniquement** : seuls `volumeHoraire` et `actif` changent. `titre` et `enseignant` restent intacts.

<figure><img src="docs/captures/07-patch-200.png" alt="PATCH /api/cours/1 en JSON Patch : 200 OK, seuls volumeHoraire et actif ont changé"><figcaption>Capture 7 – PATCH /api/cours/1 en JSON Patch : 200 OK, seuls volumeHoraire et actif ont changé</figcaption></figure>

Comportements mis en place, conformes à la RFC 6902 :

- **Atomicité** : le patch est d'abord appliqué sur une copie. Si une seule opération échoue, aucune n'est appliquée et le cours stocké ne change pas.
- **Opération `test`** (verrouillage optimiste) : `{ "op": "test", "path": "/volumeHoraire", "value": 999 }` échoue si la valeur actuelle est différente. Le serveur répond alors **409 Conflict**.
- **Validation du résultat** : le cours obtenu après le patch doit rester valide. Par exemple, `{"op":"remove","path":"/titre"}` ou `volumeHoraire = 0` → **400**.
- **Identité protégée** : toute opération sur `/id` est refusée (**400**).
- **Type de média** : un PATCH envoyé en `application/json` est refusé avec **415**.

### 4.3 PATCH – JSON Merge Patch (RFC 7396), en complément

```http
PATCH /api/cours/1
Content-Type: application/merge-patch+json

{"actif":true}
```

→ **200 OK**, `actif` repasse à `true` et les autres champs sont conservés. Ce format est plus simple (on envoie un objet partiel), mais il ne permet ni l'opération `test`, ni de distinguer « mettre à `null` » de « supprimer ».

### 4.4 Synthèse PUT vs PATCH

| Critère | PUT | PATCH |
|---|---|---|
| Sémantique | Remplace **toute** la ressource | Applique une **liste de modifications** |
| Corps | Représentation complète du cours | Document de modification (opérations RFC 6902 ou objet partiel RFC 7396) |
| Champs absents | Erreur (400) : tous les champs sont obligatoires | Non modifiés |
| Content-Type | `application/json` | `application/json-patch+json` / `application/merge-patch+json` |
| Idempotence | **Oui** | Pas garantie (ex. `add` dans un tableau). Nos `replace` le sont |
| Volume échangé | Toute la ressource | Seulement les changements |
| Risque | Écraser les modifications d'un autre client | Plus faible, et l'opération `test` permet de le contrôler |
| Usage typique | Formulaire d'édition complet | Changer un statut, un compteur ou un champ isolé |

---

## 5. Partie 4 – Codes HTTP et erreurs

### 5.1 Cas demandés (résultats obtenus)

| Situation | Code attendu | Code obtenu | Requête de test |
|---|---|---|---|
| Ressource inexistante | 404 Not Found | ✔ 404 | `GET /api/cours/999` |
| JSON invalide | 400 Bad Request | ✔ 400 | `POST /api/cours` avec `{"titre":"Oups","enseignant": }` |
| Création réussie | 201 Created | ✔ 201 | `POST /api/cours` |
| Suppression réussie | 204 No Content | ✔ 204 | `DELETE /api/cours/3` |

### 5.2 Cas supplémentaires gérés

| Situation | Code |
|---|---|
| Lecture / modification réussie | 200 OK |
| Validation échouée (champ manquant, mauvais type, `volumeHoraire` ≤ 0, champ inconnu) | 400 Bad Request |
| Identifiant non numérique (`/api/cours/abc`) | 400 Bad Request |
| Paramètre de pagination invalide (`page=0`, `size=500`) | 400 Bad Request |
| Opération `test` d'un JSON Patch en échec | 409 Conflict |
| Corps trop volumineux (> 100 ko) | 413 Payload Too Large |
| `Content-Type` non supporté | 415 Unsupported Media Type |
| Route inexistante (`/api/inconnu`) | 404 Not Found |
| Erreur inattendue (sans détail technique renvoyé au client) | 500 Internal Server Error |

### 5.3 Message d'erreur JSON standard

Toutes les erreurs passent par **un gestionnaire d'erreurs centralisé** (`src/app.js`) et ont la même forme :

```http
GET /api/cours/999
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{
  "error": "Cours non trouvé",
  "timestamp": "2026-12-16T15:40:06"
}
```

```http
HTTP/1.1 400 Bad Request

{
  "error": "JSON invalide : le corps de la requête est mal formé",
  "timestamp": "2026-12-16T15:40:06"
}
```

Le `timestamp` suit exactement le format du sujet (`AAAA-MM-JJTHH:MM:SS`). Pour les erreurs de validation, un champ facultatif `details` liste toutes les erreurs détectées, pour que le client puisse les corriger en une seule fois.

<figure><img src="docs/captures/08-get-404.png" alt="GET /api/cours/999 : 404 Not Found avec le message JSON standard"><figcaption>Capture 8 – GET /api/cours/999 : 404 Not Found avec le message JSON standard</figcaption></figure>

<figure><img src="docs/captures/09-post-json-invalide-400.png" alt="POST avec un JSON mal formé : 400 Bad Request"><figcaption>Capture 9 – POST avec un JSON mal formé : 400 Bad Request</figcaption></figure>

<figure><img src="docs/captures/10-delete-204.png" alt="DELETE /api/cours/3 : 204 No Content (pas de corps de réponse)"><figcaption>Capture 10 – DELETE /api/cours/3 : 204 No Content (pas de corps de réponse)</figcaption></figure>

Une suppression réussie renvoie **204 sans corps**. Une seconde suppression du même cours renvoie **404**. DELETE reste idempotent : l'état du serveur est identique après le premier et le second appel, seul le code de réponse change.

---

## 6. Partie 5 – Bonus : validation métier et pagination

Les **deux** bonus ont été réalisés.

### 6.1 Validation métier

Les règles s'appliquent à POST, à PUT **et au résultat d'un PATCH** (`src/validation.js`) :

| Champ | Règle |
|---|---|
| `titre` | obligatoire, chaîne non vide, 200 caractères max |
| `enseignant` | obligatoire, chaîne non vide, 200 caractères max |
| `volumeHoraire` | obligatoire, **entier strictement positif (> 0)** : `0`, `-5`, `12.5` et `"30"` sont refusés |
| `actif` | obligatoire, booléen |
| `id` | attribué par le serveur : interdit en POST, doit être égal à l'URI en PUT, non modifiable en PATCH |
| autres champs | refusés (`Champ inconnu`) |

```http
POST /api/cours
Content-Type: application/json

{"titre":"Cours vide","enseignant":"Dr. Somda","volumeHoraire":0,"actif":true}
```

```http
HTTP/1.1 400 Bad Request

{
  "error": "Données du cours invalides",
  "timestamp": "2026-12-16T15:40:06",
  "details": [ "'volumeHoraire' doit être un entier strictement positif (> 0)" ]
}
```

<figure><img src="docs/captures/11-validation-400.png" alt="POST avec volumeHoraire = 0 : 400 Bad Request (validation métier)"><figcaption>Capture 11 – POST avec volumeHoraire = 0 : 400 Bad Request (validation métier)</figcaption></figure>

### 6.2 Pagination (et filtre)

`GET /api/cours?page={n}&size={k}` : `page` commence à 1 (par défaut 1), `size` vaut 10 par défaut et 100 au maximum. Un filtre `?actif=true|false` est aussi disponible.

**Choix de conception :** le corps reste **un simple tableau de cours**, comme sans pagination, et les métadonnées passent dans les **en-têtes HTTP**. Les clients qui ignorent la pagination continuent donc de fonctionner :

```http
GET /api/cours?page=1&size=2
```

```http
HTTP/1.1 200 OK
X-Total-Count: 3
X-Total-Pages: 2
X-Page: 1
X-Page-Size: 2
Link: </api/cours?size=2&page=1>; rel="first", </api/cours?size=2&page=2>; rel="last", </api/cours?size=2&page=2>; rel="next"

[ { "id": 1, … }, { "id": 2, … } ]
```

L'en-tête `Link` (RFC 8288) donne directement les URI des pages suivante, précédente, première et dernière (principe HATEOAS).

<figure><img src="docs/captures/12-pagination-200.png" alt="GET /api/cours?page=1&size=2 : 2 cours et en-têtes de pagination (x-total-count, link)"><figcaption>Capture 12 – GET /api/cours?page=1&size=2 : 2 cours et en-têtes de pagination (x-total-count, link)</figcaption></figure>

---

## 7. Tests et validation

Trois niveaux de tests, tous au vert :

| Outil | Contenu | Résultat |
|---|---|---|
| **Tests automatisés** (`npm test`, `test/cours.test.js`) | 30 tests couvrant les parties 2 à 5 | **30 / 30 réussis** |
| **Postman** (`postman/TP-REST-Cours.postman_collection.json`) | 19 requêtes organisées par partie, 44 assertions | **44 / 44 réussies** (exécution Newman) |
| **curl** (`scripts/demo-curl.sh`) | 13 scénarios commentés | Sortie dans `docs/demo-curl-output.txt` |
| **Captures d'écran** (`docs/captures/`) | 12 captures réelles de Swagger et du navigateur, insérées dans ce rapport | Tous les codes attendus obtenus |
| **Swagger UI** (`http://localhost:3000/api-docs`) | Contrat OpenAPI 3 (`openapi.yaml`) testable dans le navigateur | Documentation de toutes les routes, schémas et erreurs |

Extrait de `npm test` (détail complet dans `docs/resultats-tests.txt`) :

```
✔ Partie 2 – Consommation (POST, GET)
✔ Partie 3 – PUT vs PATCH
✔ Partie 4 – Codes HTTP et erreurs
✔ Partie 5 – Bonus : validation métier
✔ Partie 5 – Bonus : pagination
ℹ tests 30
ℹ pass 30
ℹ fail 0
```

---

## 8. Conclusion

Ce TP a permis de concevoir une API REST qui respecte les principes du style architectural : ressources identifiées par des URI, actions portées par les verbes HTTP, échanges sans état en JSON, codes de retour précis et erreurs uniformes.

La différence entre **PUT** et **PATCH** a été mise en évidence par la pratique. PUT remplace toute la représentation et exige tous les champs. PATCH (RFC 6902) n'applique que des opérations ciblées, de façon atomique, et l'opération `test` permet de détecter les conflits.

Les bonus (validation métier et pagination par en-têtes) rapprochent l'API d'un service de production. Pour aller plus loin : une base de données persistante, l'authentification (JWT/OAuth 2), le contrôle de concurrence par `ETag` / `If-Match` (412 Precondition Failed) et le versionnement de l'API (`/api/v1`).

---

## Annexe – Installation et structure du projet

### Lancer l'API

```bash
npm install
npm start          # http://localhost:3000/api/cours  –  Swagger : http://localhost:3000/api-docs
npm test           # tests automatisés
bash scripts/demo-curl.sh    # démonstration curl (serveur démarré)
```

Postman : *Import* → `postman/TP-REST-Cours.postman_collection.json` → *Run collection*.

### Arborescence

```
tpServicesWeb/
├── RAPPORT.md / RAPPORT.pdf      ce rapport
├── README.md                     guide de démarrage rapide
├── openapi.yaml                  contrat OpenAPI 3 (Swagger)
├── package.json
├── src/                          code de l'API (voir §1)
├── test/cours.test.js            30 tests automatisés
├── postman/                      collection Postman (19 requêtes, 44 assertions)
├── scripts/demo-curl.sh          démonstration curl
├── scripts/build-postman.js      générateur de la collection Postman
└── docs/                         sorties réelles (curl, tests) et captures d'écran (docs/captures/)
```
