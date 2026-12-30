# Jalon : sons et jingles, côté Angular

> **Datation** : relevé d'Angular au HEAD `0f76884` (main) et du hub au HEAD de `main` le 2026-12-06 (lecture seule : US-016, US-017, US-018, `src/`). Le réel fait foi : re-confronter le code avant chaque tranche.
> **Source** : demande d'Olivier du 2026-12-06 (« les prochains jalons portent sur les images et les sons »), puis ses réponses à trois questions de cette session (#222 à #224).
> Document de cadrage, pas une US : il ne crée ni ne renumérote aucun CA. Les réécritures sont dans [`US-ANG-005-gestion-jingles.md`](US-ANG-005-gestion-jingles.md) (CA-16, CA-17) et la note de [`US-ANG-008-pilotage.md`](US-ANG-008-pilotage.md) (CA-4).

## Objectif

Le maître de jeu gère ses jingles depuis Angular (liste, envoi d'un fichier, suppression) et anime la partie depuis le pilotage : deux sons d'ambiance (« Attente », « Suspense ») et l'envoi d'un jingle à tous les buzzers.

**Ordre des jalons images et sons** : sons d'abord (#222, choix d'Olivier). Le Basic garde de la place pour les sons (`spiffs`, US-FW-021) ; les images (US-FW-020) attendent le CrowPanel Advanced.

**Hors jalon** (`DEBTS.md`) : médias des questions (US-ANG-003 CA-33 à 39, US-016 du hub), aperçu audio dans la liste (YAGNI, US-ANG-005 CA-2), sons automatiques (émis par le hub, aucun CA Angular).

## 1. État de départ (relevé)

- **Hub `main`** : US-016, US-017 et US-018 sont spécifiées, aucune n'est codée (`DEBTS.md` du hub : « tous les CA », `image_path` et `audio_path` valent `null`). Pas de route `/api/v1/sounds`, ni `play_sound`, ni `trigger_system_sound`, ni `play_system_sound` dans `src/`.
- **Angular `main`** : ni `SoundService`, ni `SoundList`, ni `SoundPanel`, ni route `/content/sounds`, ni lien « Jingles » dans la sidebar ; `OutboundMessage` ne porte ni `play_sound` ni `trigger_system_sound`. `Play` n'a pas de colonne de sons (le bouton de classement y est faute de panneau, #218).
- **Buzzer** : US-FW-021 (sons système WAV dans LittleFS, jingle en flux HTTP, haut-parleur I²S) est rédigée. Le firmware (PR 197, `JALON-images-et-sons.md`) a tranché : lecteur WAV maison, plus de mp3 ni d'ogg ; les sons système au lot A, les jingles seulement au lot C (flux WAV). Le hub (PR 332, décision #194) n'accepte plus que jpeg et wav à l'upload.

## 2. Tranches (une PR chacune)

Les tranches Angular 2 à 6 attendent les tranches hub correspondantes (cadrées dans la session `docs(specs)` du hub).

| # | Titre du commit | CA visés | Dépend du hub | Smoke |
|---|---|---|---|---|
| 1 | `docs(specs): frame the images and sounds milestone on the Angular side` (cette session) | — | — | non |
| 2 | `feat(sounds): list the jingles` (route `/content/sounds`, lien « Jingles ») | US-ANG-005 CA-1 à CA-3 | US-017 CA-11 à CA-14 | oui |
| 3 | `feat(sounds): upload a jingle` | CA-4 à CA-8 | US-017 CA-1 à CA-10 | oui |
| 4 | `feat(sounds): delete a jingle` | CA-9, CA-10 | US-017 CA-18 à CA-21 | oui |
| 5 | `feat(pilot): play the system sounds` (`SoundPanel`, « Attente » et « Suspense ») | CA-11 à CA-14 ; US-ANG-008 CA-4 | US-018 CA-10 à CA-13 | oui |
| 6 | `feat(pilot): play a jingle on the buzzers` | CA-15, CA-17 à CA-19 | US-017 CA-22 à CA-30 | oui |

**État** (2026-12-11) : les six tranches sont livrées ; le jalon est clos côté Angular (smokes des tranches 2 à 6 à venir). Tranche 6 : CA-15, CA-17 à CA-19 ; US-ANG-008 CA-4, part jingles (select et « Envoyer » dans `SoundPanel`, sous Attente et Suspense ; `SOUND_NOT_FOUND` dit par `Play`, décisions #233 et #234 ; smoke à venir). Tranche 4 : CA-9 et CA-10 (`SoundService.delete()`, corbeille de chaque carte de `SoundList`, confirmation avant le `DELETE`, décisions #231 et #232 ; smoke à venir). Tranche 3 : CA-4 à CA-8 (`SoundService.upload()`, dialogue `SoundUploadDialog` ouvert par « Uploader un jingle », décisions #229 et #230 ; smoke à venir). Tranche 2 : CA-1 à CA-3 (`SoundService.getAll()`, page `SoundList` sous `/content/sounds`, lien « Jingles » de la sidebar, décisions #227 et #228 ; smoke à venir). Tranche 5 : CA-11 à CA-14 ; US-ANG-008 CA-4, part sons ; `SoundPanel` dans `Play`, décision #226.

## 3. Réécritures

| CA | Ce que le jalon applique |
|---|---|
| 005 CA-5 (#225) | **wav seulement**, ≤ 10 Mo : le hub a retenu jpeg et wav (hub #194), le buzzer ne lit que le wav (lecteur maison, firmware #197). Remplace « mp3, wav, ogg » de #222. Le contrôle local porte sur le MIME wav (`audio/wav`, `audio/x-wav`, `audio/wave`) ou l'extension `.wav`, et le fichier est envoyé avec le type `audio/wav`, le seul que le hub accepte. Message inline « Seuls les fichiers wav sont acceptés » (même message pour `400 INVALID_MEDIA_TYPE`). |
| 005 CA-8 (#225) | Inchangé : 10 Mo, la limite du hub tant que le budget mémoire du buzzer n'est pas fixé (hub, § 4). Si le hub la change, CA-5 et CA-8 suivent. |
| 005 CA-16 (#223, rouvert par #343) | Livré le 2026-12-30 hors jalon : un bouton « Cibles : … » dans la ligne du jingle, qui ouvre un popover avec « Tous » et une case par buzzer connecté (US-ANG-005 CA-16). |
| 005 CA-17 (#223, réécrit par #343) | `play_sound` sans `targets` avec « Tous », sinon `targets` = les buzzers cochés. |
| 008 CA-4 (#223) | `SoundPanel` monté dans `Play`, livré par les tranches 5 et 6. |

## 4. Constats reportés d'office (hors partie jouée ou sans choix d'Olivier)

| Sujet | Comportement écrit |
|---|---|
| Fichier audio refusé par le hub à l'upload | Message inline selon le code (`INVALID_MEDIA_TYPE`, `FILE_TOO_LARGE`, `SOUND_ALREADY_EXISTS`), comme US-ANG-005 CA-5 à CA-8. |
| Nom d'un jingle, « 10 Mo » et autre échec de l'envoi (tranche 3, #230) | Nom obligatoire, 100 caractères au plus (points de code) une fois normalisé comme le hub, sinon « Nom invalide » sans appel, et sur `400 VALIDATION_ERROR` ; 10 Mo = 10 × 1024 × 1024 octets, cette taille acceptée ; tout autre échec du `POST` : « Erreur lors de l'envoi » ; dialogue ouvert. Note datée sous CA-8 de US-ANG-005. |
| Échec de la suppression d'un jingle et page rechargée (tranche 4, #231) | Tout échec du `DELETE` (`404 NOT_FOUND`, `500`, réseau, code inconnu) : toast d'erreur « Le jingle n'a pas pu être supprimé » de 4 s, liste non rechargée ; après `204`, la page affichée est relue, repli sur la dernière page si elle est vide (comme la liste des quiz). Note datée sous CA-10 de US-ANG-005. |
| Jingle supprimé entre la liste et l'envoi | Toast « Jingle introuvable sur le serveur » (`SOUND_NOT_FOUND`, CA-19). |
| Liste des jingles du panneau | Une page `limit=100` (CA-15) ; au-delà, dette. |
| Échec du chargement des jingles du panneau (tranche 6, #233, **décision d'Olivier**, partie jouée) | Toast d'erreur « Erreur lors du chargement » de 4 s (même règle que la page des jingles, #228) ; select vide, « Envoyer » désactivé. Note datée sous CA-15 de US-ANG-005. |
| Échec du chargement de la liste des jingles (tranche 2, #228) | Comme la liste des quiz (US-ANG-004 CA-18) : toast « Erreur lors du chargement » de 4 s ; rien d'autre après un premier échec ; un échec au changement de page garde la page affichée. Note datée sous CA-3 de US-ANG-005. |
| Son envoyé sans buzzer connecté | Rien de spécial : le hub traite sans erreur (US-017 CA-30, US-018 CA-9). |

## 5. Points à challenger

- Pas d'écoute avant envoi : le maître découvre son jingle sur le buzzer. Réouverture : un maître qui le demande.
- Le panneau est dans `Play` tout le temps (US-ANG-008 CA-4) : l'encombrement sur la page de pilotage n'a pas été vu dans un navigateur.
- Le format est maintenant contraint (wav, #225) : débit et fréquence du wav ne sont pas contrôlés (le hub ne vérifie que le type et la taille) ; un wav trop lourd pour le buzzer reste muet. Le buzzer ne lit les jingles qu'au lot C : d'ici là, le panneau les envoie sans effet audible.
- Un wav de 10 Mo dure plusieurs minutes en 16 kHz mono ; la limite sera sans doute abaissée quand le firmware fixera son budget.
