# US-ANG-013 — Parler au hub en HTTPS et donner son empreinte aux buzzers

## 📋 Contexte projet

Voir [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) pour la description complète du projet et de ses quatre applications.

---

## 🎯 User Story

> **En tant que** personne qui emprunte les buzzers, avec le hub et Angular sur **mon** PC,
> **je veux** que le hub parle en HTTPS **sans rien changer à ce que je fais dans Angular**, et que l'écran « Ajouter un buzzer » transmette à chaque buzzer **l'empreinte** du certificat de mon hub,
> **afin que** les identifiants et les jetons ne circulent plus en clair et que le buzzer ne parle **qu'à mon hub**.

> **Rédigée le 2026-12-25** dans la session `docs(specs): pin the hub certificate at pairing` (décision #333), tranche 3 du découpage de [US-FW-025](https://github.com/ODehel/quiz-live-buzzer/blob/main/docs/specs/US-FW-025-parler-au-hub-en-https.md) (firmware, PR #330, décision #260 du dépôt du buzzer). **Aucun code.** Choix d'Olivier (2026-12-25, décision #260 du firmware) : certificat **auto-signé** du hub, **épinglé** par le buzzer ; son empreinte SHA-256 passe par l'appairage Bluetooth. Le reste est constat reporté d'office (hors partie jouée : démarrage, configuration, appairage).

---

## 🔌 Ce qui change pour Angular

| Flux | Aujourd'hui | Après |
|---|---|---|
| REST (`/api`, `/uploads`) | chemins relatifs, proxy de `ng serve` vers `http://localhost:3000` | mêmes chemins relatifs ; le proxy vise `https://localhost:3000` avec `secure: false` (il ne vérifie pas le certificat) |
| WebSocket | `ws://localhost:3000/ws`, direct | `ws://localhost:4200/ws` : **le même proxy** (`ws: true`) relaie vers le hub en TLS ; le navigateur ne voit jamais le certificat |
| Jeton (JWT) | envoyé à l'origine de l'application seulement (#236) | inchangé |
| Web Bluetooth | `http://localhost:4200`, contexte sécurisé | inchangé : Angular **reste en HTTP** sur `localhost` |
| Empreinte du hub | n'existe pas | lue au hub, écrite à chaque buzzer (CA-1 à CA-8) |

**Pourquoi relayer le WebSocket par le proxy** (constat reporté d'office, voir 1) : un `wss://localhost:3000` direct obligerait à ouvrir une fois `https://localhost:3000` dans Chrome pour accepter l'exception, dans chaque profil, et casserait en silence quand le certificat change. Le proxy évite toute action de l'emprunteur.

---

## ✅ Critères d'acceptance

> 🧪 **Exigence de couverture** — Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md). La lecture de l'empreinte et l'écriture sont prouvées en unitaire ; le transport TLS par les e2e Playwright contre le vrai hub (CA-9, CA-10).

### Lire l'empreinte du hub

| # | Critère | Résultat attendu |
|---|---|---|
| CA-1 | `/buzzers/add` s'ouvre | Angular lit **une fois** l'empreinte SHA-256 du certificat du hub par `GET /api/v1/certificate/fingerprint` (jeton d'Angular ; réponse `{ "fingerprint": "…" }`, US-024 CA-9 du hub) et la garde **en mémoire** : ni `localStorage` ni `sessionStorage` |
| CA-2 | L'empreinte est lue | Elle est normalisée : **64 chiffres hexadécimaux en minuscules**, sans séparateur (majuscules et `:` acceptés en lecture) ; une valeur qui n'a pas cette forme compte comme un échec (CA-3) |
| CA-3 | La lecture est en cours | « Choisir un buzzer » est désactivé (il le serait aussi sans Web Bluetooth, US-ANG-012 CA-17) ; la lecture est lancée **à l'ouverture** et non au clic, pour que `requestDevice` reste dans le geste de l'utilisateur |
| CA-4 | La lecture échoue (hub injoignable, `401`, `404` d'un hub sans TLS, forme invalide) | « Choisir un buzzer » reste désactivé et un bandeau d'avertissement (icône `triangle-alert`, même gabarit que US-ANG-012 CA-17) dit : « L'empreinte du hub n'a pas pu être lue. Vérifiez que le hub est démarré, puis rechargez la page. » Les champs restent saisissables ; pas de nouvelle tentative automatique |

### L'écrire à chaque buzzer

| # | Critère | Résultat attendu |
|---|---|---|
| CA-5 | Un buzzer est choisi (US-ANG-012 CA-11) | `configuration` porte **toujours** `hubFingerprint` en plus des champs existants, **même quand le buzzer a déjà un compte et que le volet est vide** : un buzzer qui n'a pas l'empreinte ne se connecte plus (US-FW-025 CA-9). Le JSON le plus long (bornes de US-ANG-012 CA-7) fait **386 octets**, sous les 512 de l'écriture |
| CA-6 | `result` notifie `{"invalid":[…]}` avec `hubFingerprint` | Le champ s'affiche « empreinte du hub » dans « Refusé : … », à sa place dans l'ordre reçu (le contrat le place après `accountPassword`) ; US-ANG-012 CA-14 s'étend à ce libellé |
| CA-7 | `result` notifie `{"saved":true}` | Inchangé (US-ANG-012 CA-13) : l'empreinte n'est **ni affichée** ni gardée dans la ligne du buzzer |
| CA-8 | Un second buzzer est configuré dans la même visite | Il reçoit la **même** empreinte lue à l'ouverture, sans nouvelle lecture ; l'empreinte reste en mémoire jusqu'à la fermeture de la page |

### Transport

| # | Critère | Résultat attendu |
|---|---|---|
| CA-9 | Le hub sert en TLS | Chaque appel REST d'Angular (`/api/v1/…`, `/uploads/…`) aboutit comme avant, **sans changer un chemin** dans le code : seul le proxy de développement (`proxy.conf.json`) change de cible |
| CA-10 | Le hub sert en TLS | Le WebSocket s'ouvre par `ws://<hôte d'Angular>/ws` relayé par le proxy ; les messages, l'authentification (`auth_success`) et la reprise après redémarrage du hub (US-ANG-010) sont **inchangés** |
| CA-11 | Le pied de sidebar ou toute vue affiche l'adresse du serveur (`SERVER_ADDRESS`) | Elle reste celle du **hub** (`localhost:3000`), non celle du proxy : l'adresse affichée ne se déduit plus de `wsUrl` mais d'une valeur d'environnement dédiée |
| CA-12 | Le navigateur de l'emprunteur | N'a **aucune exception de certificat** à accepter : il ne parle qu'au proxy en HTTP, sur `localhost` |

---

## 🔍 Constats reportés d'office

1. **WebSocket relayé par le proxy** (CA-10, CA-12) : choix de l'agent de spécification (le comportement le plus simple pour l'emprunteur) ; l'autre voie, `wss://` direct avec exception de certificat, est écartée. À challenger.
2. **Pas de vérification du certificat par Angular** : le proxy utilise `secure: false` et lit l'empreinte sur le même PC (boucle locale) ; Angular **ne compare pas** l'empreinte à ce que le proxy a vu. Un hub distant ou un navigateur hors du PC du hub ne sont pas couverts (US-ANG-012 suppose déjà le hub et Angular sur le même PC).
3. **Hub au certificat renouvelé** : l'empreinte lue change ; les buzzers déjà appairés ne se connectent plus et doivent repasser par cet écran (US-FW-025 constat 2, CA-9). Angular ne le détecte pas et ne prévient pas.
4. **Aucune empreinte affichée** (CA-7) : YAGNI ; elle n'est pas secrète mais n'aide pas l'emprunteur.
5. **Production** : `environment.ts` porte déjà `wss://set-by-ci.invalid/ws` ; l'adresse réelle reste injectée par la CI/CD, hors périmètre.
6. **Médias** : le hub construit les URL de médias envoyées aux **buzzers** (`SERVER_BASE_URL`, `http://…` aujourd'hui) ; Angular n'utilise que des chemins relatifs, donc rien à changer ici ; le passage en `https` de ces URL est côté hub.

---

## 🧪 Preuves attendues (tranche 3)

- Unitaire : lecture et garde en mémoire de l'empreinte (CA-1 à CA-4, CA-8), JSON écrit (CA-5), libellé du refus (CA-6), adresse affichée (CA-11).
- e2e Playwright contre le **vrai hub en TLS** : l'application de développement joint le hub (CA-9, CA-10) ; `e2e/hub.ts` et `e2e/fake-buzzer.ts` passent en `https` / `wss` avec un certificat non vérifié ; un faux buzzer **épingle l'empreinte** publiée par le hub, ce qui prouve que le point d'accès rend bien le SHA-256 du certificat réellement servi ; `e2e/buzzer-add.spec.ts` vérifie que le faux Bluetooth reçoit cette même empreinte.
- `scripts/e2e-hub.mjs` (sonde de santé) et `scripts/fake-hub.mjs` suivent le schéma du hub.
- Pas de smoke test contre un vrai buzzer avant la tranche 4 du firmware.

---

## 🔗 Découpage et dépendances

| Tranche | Dépôt | Contenu |
|---|---|---|
| 1 | firmware | essai du client TLS sur le Basic |
| 2 | hub | TLS, certificat persistant, empreinte publiée (**avant** cette tranche : le job `e2e` d'Angular lance le `main` du hub) |
| **3** | **Angular** | **cette US** : `feat(buzzers)` |
| 4 | firmware | CA-1 à CA-9 de US-FW-025 câblés |

**Choix d'Olivier (2026-12-25, carte du hub)** : **un seul port, tout en TLS** ; le hub ne garde pas de HTTP en clair. CA-9 et CA-10 restent donc entiers.

**À coordonner avec la session du hub** : la fenêtre entre la fusion du hub et celle d'Angular, où le job `e2e` d'Angular lancerait un hub TLS avec des tests en `http` (sans HTTP de repli, la tranche 3 doit être prête quand le hub fusionne, ou le job `e2e` reste rouge entre les deux) ; le nom du point d'accès de l'empreinte.

## 🔗 Documents liés

| Document | Contenu |
|---|---|
| [US-FW-025](https://github.com/ODehel/quiz-live-buzzer/blob/main/docs/specs/US-FW-025-parler-au-hub-en-https.md) | Modèle d'épinglage, CA-4 à CA-9 côté buzzer |
| [US-ANG-012](US-ANG-012-ajouter-un-buzzer.md) | Écran « Ajouter un buzzer » étendu par CA-5 à CA-8 |
| [US-ANG-010](US-ANG-010-robustesse-reconnexion.md) | Reprise du WebSocket, inchangée |

---

**Dernière mise à jour** : 2026-12-26 (`feat(buzzers): give each buzzer the hub certificate fingerprint`)
**Statut** : Implémentée (décision #334) : CA-1 à CA-12. CA-1 à CA-8 et CA-11 en unitaire ; CA-1, CA-5, CA-8, CA-9 et CA-10 par les e2e contre le hub en TLS, où chaque faux buzzer contrôle le certificat avant de se connecter ; CA-12 en découle (le navigateur ne joint que `ng serve`). CA-1, CA-2, CA-5, CA-8, CA-9 et CA-10 jouées le 2026-12-30 contre quatre vrais buzzers, connectés en HTTPS (décision #342).
