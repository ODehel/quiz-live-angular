# US-ANG-012 — Ajouter un buzzer par Bluetooth

## 📋 Contexte projet

Voir [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) pour la description complète du projet et de ses quatre applications.

---

## 🎯 User Story

> **En tant que** personne qui emprunte les buzzers, avec le hub et Angular sur **mon** PC resté sur le Wi-Fi de **ma** box,
> **je veux** taper **une fois** le nom et le mot de passe de mon Wi-Fi, puis choisir chaque buzzer dans la liste Bluetooth du navigateur,
> **afin qu'** il reçoive le Wi-Fi, redémarre et trouve le hub seul, sans portail ni QR ni dix saisies.
>
> **Et** le propriétaire donne à un buzzer neuf son compte `quiz_buzzer_NN` par le même écran, dans un volet « Compte » replié.

> **Rédigée le 2026-12-20** dans la session `feat(buzzers): add a buzzer over Bluetooth` (décision #318), tranche 4 du découpage de [US-FW-024](https://github.com/ODehel/quiz-live-buzzer/blob/main/docs/specs/US-FW-024-appairage-bluetooth-depuis-angular.md) (firmware, décisions #239, #242, #243 du dépôt du buzzer). **Choix d'Olivier (2026-12-20, cartes)** : l'US est écrite dans la PR de code ; la maquette [`quiz-buzzer-buzzers-add.html`](../quiz-buzzer-buzzers-add.html) est écrite dans la même PR, cible visuelle (décision #267) ; le volet « Compte » est inclus ; la preuve est faite en unitaire et par un e2e Playwright contre un faux `navigator.bluetooth` ; scope de commit `buzzers` (« Buzzers »).

---

## 🔌 Contrat Bluetooth (repris tel quel de US-FW-024)

Source de vérité : US-FW-024, section « Contrat Bluetooth » (dépôt `quiz-live-buzzer`). Recopié ici pour l'écran ; en cas d'écart, le firmware fait foi.

- **Nom annoncé** : `BuzzOLive-XXXX` (4 derniers chiffres hexadécimaux, en majuscules, de la MAC Bluetooth du buzzer), dans la réponse au scan.
- **Visibilité** : un buzzer est visible en Bluetooth de son allumage à son premier `auth_success` (US-FW-024 CA-1, CA-2), puis plus jusqu'au prochain démarrage. Un `401` ou un `400` au login le laisse visible.
- **Un service** et **trois caractéristiques** :

  | Attribut | UUID | Accès |
  |---|---|---|
  | service | `17ace2bd-4c65-40e8-a56d-1dd6de2d238e` | annoncé ; `requestDevice({ filters: [{ services: [<service>] }] })` |
  | `identity` | `32978cd4-0cb9-4943-a2ae-befb29ef4546` | lecture |
  | `configuration` | `7417d50b-571b-4fe2-bf14-79ebb731c87c` | écriture avec réponse |
  | `result` | `197ff8e6-fb4e-408b-b87c-1b15e1fa4266` | notification |

- **`identity`** : `{"account":"quiz_buzzer_03"}`, ou `{"account":null}` sans compte enregistré valide. Jamais de mot de passe ni de Wi-Fi.
- **`configuration`** : un objet JSON d'au plus **512 octets** (échappements compris) `{"wifiSsid":"…","wifiPassword":"…"}`, plus, facultatifs **ensemble**, `"accountName"` et `"accountPassword"`, plus `"character"` (`"male"` ou `"female"`, facultatif : absent, le buzzer garde son réglage). Bornes (US-FW-022 CA-7) : `wifiSsid` de 1 à 32 octets UTF-8, `wifiPassword` de 8 à 63, `accountName` de 1 à 64, `accountPassword` de 12 à 72.
- **`result`** : notifié après chaque écriture : `{"saved":true}` (le buzzer enregistre et redémarre 2 s après), ou `{"invalid":[…]}` avec les champs fautifs dans l'ordre `wifiSsid`, `wifiPassword`, `accountName`, `accountPassword` (puis `hubFingerprint`, `character`). Sans compte envoyé ni compte valide enregistré, le buzzer refuse (`accountName` et `accountPassword`, US-FW-024 CA-5).
- **Contraintes du navigateur** (US-FW-024 constat 2) : Web Bluetooth n'existe que dans Chrome et Edge, et seulement en contexte sécurisé (`http://localhost` sur le PC du hub, ou HTTPS). Un clic par buzzer dans la liste du navigateur.

---

## ✅ Critères d'acceptance

> 🧪 **Exigence de couverture** — Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md). Le contrat Bluetooth (`BuzzerBluetooth`) et l'écran (`BuzzerAdd`) sont prouvés en unitaire contre un faux Bluetooth ; le parcours complet par un e2e Playwright (`e2e/buzzer-add.spec.ts`) contre un faux `navigator.bluetooth` injecté dans la page. Joué contre quatre vrais buzzers le 2026-12-30 (décision #342).

---

### Accès à l'écran

| # | Critère | Résultat attendu |
|---|---|---|
| CA-1 | La sidebar est affichée | Une section « Buzzers », après « Parties », porte le lien « Ajouter un buzzer » (icône Lucide `bluetooth`, 18 px), vers `/buzzers/add`, mis en évidence (`active`, `aria-current="page"`) sur cette page |
| CA-2 | Une partie est en cours | Le lien « Ajouter un buzzer » reste actif : ni cadenas, ni infobulle, ni garde sur la route (constat reporté d'office : hors partie jouée, comportement le plus simple) |
| CA-3 | `/buzzers/add` est ouverte | La page s'affiche dans le shell (sidebar, topbar), protégée comme les autres pages par `authGuard` ; le fil d'Ariane est « Accueil / Buzzers / Ajouter » ; le titre de page est « Ajouter un buzzer » |

### Wi-Fi et compte

| # | Critère | Résultat attendu |
|---|---|---|
| CA-4 | La page s'ouvre | Une section « Wi-Fi de la box » (icône `wifi`) montre les champs « Nom du Wi-Fi » (texte) et « Mot de passe du Wi-Fi » (masqué), vides, et l'aide « Tapés une fois pour tous les buzzers de cette visite. Gardés tant que la page reste ouverte, jamais enregistrés. » |
| CA-5 | On a choisi un ou plusieurs buzzers | Le Wi-Fi saisi reste dans les champs tant que la page est ouverte ; il n'est écrit ni dans `localStorage` ni dans `sessionStorage`, et il est perdu en quittant la page (constat reporté d'office) |
| CA-6 | La page s'ouvre | Une section « Compte » est **repliée** : un bouton « Compte » (icône `key-round`, chevron `chevron-right` tourné d'un quart dépliée, `aria-expanded="false"`, sous-titre « Pour un buzzer neuf seulement ») la déplie et la replie. Dépliée, elle montre « Nom du compte » (texte) et « Mot de passe du compte » (masqué), et l'aide « Facultatif : les deux champs ensemble, ou aucun. » Replier le volet **vide** les deux champs : aucun compte n'est envoyé au buzzer suivant (CA-11), et le volet se rouvre vide (décision #362) |

### Validation avant tout appel

| # | Critère | Résultat attendu |
|---|---|---|
| CA-7 | On clique « Choisir un buzzer » | Les champs sont jugés **avant** tout appel au Bluetooth, en octets UTF-8, sans retirer d'espaces : nom du Wi-Fi de 1 à 32, mot de passe du Wi-Fi de 8 à 63 ; si l'un des deux champs du compte est rempli, nom du compte de 1 à 64 et mot de passe du compte de 12 à 72 (les deux vides : aucun compte, valide). Un champ hors bornes reçoit `aria-invalid="true"` et un message sous lui, relié par `aria-describedby` : « Le nom du Wi-Fi doit faire de 1 à 32 octets », « Le mot de passe du Wi-Fi doit faire de 8 à 63 octets », « Le nom du compte doit faire de 1 à 64 octets », « Le mot de passe du compte doit faire de 12 à 72 octets ». Le volet « Compte » replié est vide (CA-6) : un champ du compte fautif est donc toujours visible. Rien n'est demandé au navigateur tant qu'un champ est fautif |
| CA-8 | Un champ fautif est corrigé | Son message reste jusqu'au clic suivant sur « Choisir un buzzer », qui juge à nouveau (validation à la soumission, comme US-ANG-009 CA-6) |

### Choisir et configurer un buzzer

| # | Critère | Résultat attendu |
|---|---|---|
| CA-9 | Les champs sont valides et on clique « Choisir un buzzer » (bouton principal, icône `bluetooth`) | Le navigateur ouvre sa liste filtrée sur le service du contrat : `navigator.bluetooth.requestDevice({ filters: [{ services: ['17ace2bd-4c65-40e8-a56d-1dd6de2d238e'] }] })`. Le bouton est désactivé jusqu'à la fin du traitement du buzzer choisi |
| CA-10 | On ferme la liste du navigateur sans choisir (`NotFoundError`) | Rien ne se passe : aucun message, aucune ligne, le bouton redevient actif (constat reporté d'office) |
| CA-11 | Un buzzer est choisi | Angular se connecte (GATT), lit `identity`, s'abonne aux notifications de `result` **avant** d'écrire, puis écrit `configuration` avec réponse : `JSON.stringify` de `{ wifiSsid, wifiPassword }`, plus `accountName` et `accountPassword` si le compte est rempli, puis toujours `hubFingerprint` (US-ANG-013 CA-5), dans cet ordre de clés |
| CA-12 | Le buzzer choisi n'a pas de compte (`{"account":null}`) et le compte est vide | **Rien n'est écrit** (le buzzer refuserait, US-FW-024 CA-5) : la connexion est fermée, le volet « Compte » s'ouvre et affiche (`role="alert"`, icône `triangle-alert`, bandeau d'avertissement) « Ce buzzer n'a pas de compte : renseignez le nom et le mot de passe du compte, puis choisissez-le à nouveau. » ; aucune ligne n'est ajoutée. Le message disparaît au clic suivant sur « Choisir un buzzer » |
| CA-13 | `result` notifie `{"saved":true}` | Une section « Buzzers configurés » (icône `list`) liste le buzzer : icône `bluetooth`, le nom du périphérique (`BuzzOLive-XXXX` ; « — » si le navigateur ne le donne pas), le compte que le buzzer **a désormais** (celui envoyé, sinon celui lu dans `identity` ; `saved` en est la seule preuve, le buzzer n'est pas relu) et l'état « Enregistré, il redémarre » (succès, vert). La connexion est fermée |
| CA-14 | `result` notifie `{"invalid":[…]}` | La ligne porte l'état « Refusé : » suivi des champs refusés, dans l'ordre reçu, en français et séparés par des virgules : « nom du Wi-Fi », « mot de passe du Wi-Fi », « nom du compte », « mot de passe du compte », « empreinte du hub » (US-ANG-013 CA-6), « personnage » (erreur, rouge). Rien n'étant enregistré, le compte montré est celui **lu** dans `identity` (« Sans compte » s'il était `null`). La connexion est fermée |
| CA-15 | La connexion échoue, se perd, `identity` ou `result` n'est pas lisible, ou aucune réponse n'arrive **15 s** après le choix du buzzer | La ligne porte le nom (« — » si aucun buzzer n'a été choisi ou que le navigateur ne donne pas de nom), **sans compte**, et l'état « Échec : connexion perdue ou pas de réponse » (erreur, rouge) ; la connexion est fermée ; le bouton redevient actif. Une erreur de la liste du navigateur autre que sa fermeture (`NotFoundError`, CA-10) compte comme un échec. Délai de 15 s : choix de l'agent (constat reporté d'office) |
| CA-16 | Plusieurs buzzers sont configurés | Les lignes s'ajoutent dans l'ordre des choix ; la section « Buzzers configurés » n'est affichée qu'à partir de la première ligne. La liste est perdue en quittant la page (comme le Wi-Fi, CA-5) |

### Personnage des réactions

| # | Critère | Résultat attendu |
|---|---|---|
| CA-18 | La page s'ouvre | Une section « Personnage » (icône `user-round`), entre « Wi-Fi de la box » et « Compte », montre trois boutons exclusifs (`aria-pressed`) : « Inchangé » (appuyé), « Masculin », « Féminin », et l'aide « Les réactions du buzzer à l’écran. « Inchangé » garde le réglage du buzzer. » (US-FW-014 CA-9, décision #367) |
| CA-19 | On choisit un buzzer | « Inchangé » : `configuration` ne porte **pas** de clé `character` (le buzzer garde son réglage ; `identity` ne le donne pas). « Masculin » ou « Féminin » : elle porte `"character":"male"` ou `"female"`, **après** `hubFingerprint`. Le choix reste pour les buzzers suivants de la visite, comme le Wi-Fi (CA-5), et n'est jamais enregistré ; le JSON le plus long fait 407 octets, sous les 512. Un firmware antérieur ignore la clé |

### Navigateur sans Bluetooth

| # | Critère | Résultat attendu |
|---|---|---|
| CA-17 | Le navigateur n'a pas Web Bluetooth (`navigator.bluetooth` absent) ou la page n'est pas en contexte sécurisé (`!isSecureContext`) | Le bouton « Choisir un buzzer » est désactivé et un message l'explique (icône `bluetooth-off`, bandeau d'avertissement) : « Le Bluetooth n'est pas disponible dans ce navigateur. Ouvrez Buzz’O’Live dans Chrome ou Edge, à l’adresse http://localhost sur le PC du hub. » Les champs restent saisissables (constat reporté d'office) |

---

## 🧭 Constats reportés d'office (hors partie jouée, comportement le plus simple)

À challenger par Olivier à la revue de la PR (décision #318) :

1. **Wi-Fi en mémoire seulement** (CA-5) : jamais dans `localStorage` ni `sessionStorage` ; perdu en quittant la page.
2. **Liste du navigateur fermée sans choix** (CA-10) : rien, aucun message.
3. **Navigateur sans Web Bluetooth ou contexte non sécurisé** (CA-17) : message et bouton désactivé.
4. **Lien non verrouillé pendant une partie** (CA-2) : un buzzer visible en Bluetooth n'a pas de hub, donc ne joue pas ; rien à protéger.
5. **Tout autre échec** (CA-15) : une ligne en erreur, délai de **15 s** du choix du buzzer à la réponse de `result` (connexion GATT, lecture, écriture et notification comprises).
6. **Compte affiché = compte du buzzer après l'échange** (CA-13, CA-14) : celui envoyé quand il est enregistré, celui lu sinon. Réécrit par la décision #342 : la ligne montrait le compte d'avant l'écriture, donc « Sans compte » pour un buzzer qui venait d'en recevoir un.
7. **Taille du JSON non jugée par Angular** : avec les bornes de CA-7, le JSON tient en 512 octets sauf caractères échappés en masse (caractères de contrôle) ; le buzzer le refuserait alors (les quatre champs, CA-14).

---

## 🔗 Documents liés

| Document | Contenu |
|---|---|
| [US-FW-024 — Appairage Bluetooth depuis Angular](https://github.com/ODehel/quiz-live-buzzer/blob/main/docs/specs/US-FW-024-appairage-bluetooth-depuis-angular.md) | Contrat Bluetooth, source de vérité |
| [US-FW-022](https://github.com/ODehel/quiz-live-buzzer/blob/main/docs/specs/) | Bornes des champs (CA-7) |
| [US-ANG-013](US-ANG-013-hub-en-https.md) | Ajoute `hubFingerprint` à `configuration` (CA-5 à CA-8) et son libellé de refus (CA-14) |
| [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) | Stack, principes, conventions de code |
| [Maquette « Buzzers › Ajouter »](../quiz-buzzer-buzzers-add.html) | Cible visuelle, quatre états |

---

**Dernière mise à jour** : 2027-01-02 (`feat(buzzers): choose the character when pairing a buzzer`)
**Statut** : Implémentée (2026-12-20, décision #318) : CA-1 à CA-19 (CA-18 et CA-19 : personnage des réactions, décision #367 ; non jouées sur carte à l'écriture). Prouvée en unitaire et par un e2e contre un faux `navigator.bluetooth`. Jouée le 2026-12-30 contre quatre CrowPanel Advance, Chrome sous Windows, jusqu'au lobby (décision #342) ; non vus : Edge, CA-10 et CA-14 (en dette).
