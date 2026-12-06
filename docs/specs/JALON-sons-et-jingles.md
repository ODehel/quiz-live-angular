# Jalon : sons et jingles, côté Angular

> **Datation** : relevé d'Angular au HEAD `0f76884` (main) et du hub au HEAD de `main` le 2026-12-06 (lecture seule : US-016, US-017, US-018, `src/`). Le réel fait foi : re-confronter le code avant chaque tranche.
> **Source** : demande d'Olivier du 2026-12-06 (« les prochains jalons portent sur les images et les sons »), puis ses réponses à trois questions de cette session (#222 à #224).
> Document de cadrage, pas une US : il ne crée ni ne renumérote aucun CA. Les réécritures sont dans [`US-ANG-005-gestion-jingles.md`](US-ANG-005-gestion-jingles.md) (CA-16, CA-17) et la note de [`US-ANG-008-pilotage.md`](US-ANG-008-pilotage.md) (CA-4).

## Objectif

Le maître de jeu gère ses jingles depuis Angular (liste, envoi d'un fichier, suppression) et anime la partie depuis le pilotage : deux sons d'ambiance (« Waiting », « Suspense ») et l'envoi d'un jingle à tous les buzzers.

**Ordre des jalons images et sons** : sons d'abord (#222, choix d'Olivier). Le Basic garde de la place pour les sons (`spiffs`, US-FW-021) ; les images (US-FW-020) attendent le CrowPanel Advanced.

**Hors jalon** (`DEBTS.md`) : médias des questions (US-ANG-003 CA-33 à 39, US-016 du hub), ciblage des buzzers (US-ANG-005 CA-16), aperçu audio dans la liste (YAGNI, US-ANG-005 CA-2), sons automatiques (émis par le hub, aucun CA Angular).

## 1. État de départ (relevé)

- **Hub `main`** : US-016, US-017 et US-018 sont spécifiées, aucune n'est codée (`DEBTS.md` du hub : « tous les CA », `image_path` et `audio_path` valent `null`). Pas de route `/api/v1/sounds`, ni `play_sound`, ni `trigger_system_sound`, ni `play_system_sound` dans `src/`.
- **Angular `main`** : ni `SoundService`, ni `SoundList`, ni `SoundPanel`, ni route `/content/sounds`, ni lien « Jingles » dans la sidebar ; `OutboundMessage` ne porte ni `play_sound` ni `trigger_system_sound`. `Play` n'a pas de colonne de sons (le bouton de classement y est faute de panneau, #218).
- **Buzzer** : US-FW-021 (sons système WAV dans LittleFS, jingle en flux HTTP, haut-parleur I²S) est rédigée ; le format réellement lu n'est pas tranché côté firmware.

## 2. Tranches (une PR chacune)

Les tranches Angular 2 à 6 attendent les tranches hub correspondantes (cadrées dans la session `docs(specs)` du hub).

| # | Titre du commit | CA visés | Dépend du hub | Smoke |
|---|---|---|---|---|
| 1 | `docs(specs): frame the images and sounds milestone on the Angular side` (cette session) | — | — | non |
| 2 | `feat(sounds): list the jingles` (route `/content/sounds`, lien « Jingles ») | US-ANG-005 CA-1 à CA-3 | US-017 CA-11 à CA-14 | oui |
| 3 | `feat(sounds): upload a jingle` | CA-4 à CA-8 | US-017 CA-1 à CA-10 | oui |
| 4 | `feat(sounds): delete a jingle` | CA-9, CA-10 | US-017 CA-18 à CA-21 | oui |
| 5 | `feat(pilot): play the system sounds` (`SoundPanel`, « Waiting » et « Suspense ») | CA-11 à CA-14 ; US-ANG-008 CA-4 | US-018 CA-10 à CA-13 | oui |
| 6 | `feat(pilot): play a jingle on the buzzers` | CA-15, CA-17 à CA-19 | US-017 CA-22 à CA-30 | oui |

## 3. Réécritures

| CA | Ce que le jalon applique |
|---|---|
| 005 CA-5, CA-8 (#222) | Inchangés : mp3, wav, ogg, 10 Mo, comme le hub. Pas d'avertissement sur le format lu par le buzzer ; un format illisible est une dette firmware. |
| 005 CA-16 (#223) | Repoussé : pas de select de ciblage. |
| 005 CA-17 (#223) | `play_sound` sans `targets` : broadcast. |
| 008 CA-4 (#223) | `SoundPanel` monté dans `Play`, livré par les tranches 5 et 6. |

## 4. Constats reportés d'office (hors partie jouée ou sans choix d'Olivier)

| Sujet | Comportement écrit |
|---|---|
| Fichier audio refusé par le hub à l'upload | Message inline selon le code (`INVALID_MEDIA_TYPE`, `FILE_TOO_LARGE`, `SOUND_ALREADY_EXISTS`), comme US-ANG-005 CA-5 à CA-8. |
| Jingle supprimé entre la liste et l'envoi | Toast « Jingle introuvable sur le serveur » (`SOUND_NOT_FOUND`, CA-19). |
| Liste des jingles du panneau | Une page `limit=100` (CA-15) ; au-delà, dette. |
| Son envoyé sans buzzer connecté | Rien de spécial : le hub traite sans erreur (US-017 CA-30, US-018 CA-9). |

## 5. Points à challenger

- Pas d'écoute avant envoi : le maître découvre son jingle sur le buzzer. Réouverture : un maître qui le demande.
- Le panneau est dans `Play` tout le temps (US-ANG-008 CA-4) : l'encombrement sur la page de pilotage n'a pas été vu dans un navigateur.
- Le format réellement joué par le buzzer n'est pas tranché ; le jalon ne le contraint pas (#222).
