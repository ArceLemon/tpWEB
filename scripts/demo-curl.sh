#!/usr/bin/env bash
# Démonstration complète de l'API avec curl (parties 2 à 5 du TP).
# Prérequis : serveur démarré (npm start) ; bash + curl (Git Bash sous Windows).
# Usage : bash scripts/demo-curl.sh [URL_DE_BASE]

BASE="${1:-http://localhost:3000}/api/cours"

step() { printf '\n\n==================== %s ====================\n' "$1"; }
show() { printf '$ %s\n' "$*"; "$@" ; }

# Envoi d'un corps JSON : passé par l'entrée standard pour garantir l'UTF-8
# (sous Windows, les arguments -d de curl sont convertis dans la page de code locale).
# Usage : send METHODE URL CONTENT-TYPE CORPS
send() {
  printf '$ curl -s -i -X %s "%s" -H "Content-Type: %s" -d '"'"'%s'"'"'\n' "$1" "$2" "$3" "$4"
  printf '%s' "$4" | curl -s -i -X "$1" "$2" -H "Content-Type: $3" --data-binary @-
}

step "2.1 POST - Création d'un cours (201 Created)"
send POST "$BASE" application/json '{"titre":"Architecture Logicielle","enseignant":"Dr. Somda","volumeHoraire":24,"actif":true}'

step "2.2 GET - Liste des cours (200 OK)"
show curl -s -i "$BASE"

step "GET - Lecture d'un cours (200 OK)"
show curl -s -i "$BASE/1"

step "3. PUT - Remplacement complet (200 OK)"
send PUT "$BASE/1" application/json '{"id":1,"titre":"Services Web Avancés","enseignant":"Dr. Somda","volumeHoraire":36,"actif":true}'

step "3. PUT incomplet - champ 'actif' manquant (400 Bad Request)"
send PUT "$BASE/1" application/json '{"titre":"Services Web Avancés","enseignant":"Dr. Somda","volumeHoraire":36}'

step "3. PATCH - JSON Patch RFC 6902 (200 OK)"
send PATCH "$BASE/1" application/json-patch+json '[{"op":"replace","path":"/volumeHoraire","value":40},{"op":"replace","path":"/actif","value":false}]'

step "3. PATCH - JSON Merge Patch RFC 7396 (200 OK)"
send PATCH "$BASE/1" application/merge-patch+json '{"actif":true}'

step "4. Ressource inexistante (404 Not Found)"
show curl -s -i "$BASE/999"

step "4. JSON invalide (400 Bad Request)"
send POST "$BASE" application/json '{"titre":"Oups","enseignant": }'

step "4. Suppression réussie (204 No Content)"
show curl -s -i -X DELETE "$BASE/3"

step "4. Suppression d'un cours déjà supprimé (404 Not Found)"
show curl -s -i -X DELETE "$BASE/3"

step "5. Bonus - Validation métier volumeHoraire > 0 (400 Bad Request)"
send POST "$BASE" application/json '{"titre":"Cours vide","enseignant":"Dr. Somda","volumeHoraire":0,"actif":true}'

step "5. Bonus - Pagination (page 1, 2 éléments par page)"
show curl -s -i "$BASE?page=1&size=2"

echo
