# Smoke : mesurer dans le navigateur et relire le résultat

Règles pour tout script de smoke (PowerShell 7, hors dépôt) qui fait mesurer la page
par un petit programme collé dans la console F12. Le code vit hors dépôt ; ce document
est la seule trace dans le dépôt.

## Le problème et sa cause

Le programme attend (`await`) que la page soit dessinée avant de mesurer, puis appelle
`copy(json)` pour que le script relise le résultat avec `Get-Clipboard`. Après une attente,
le navigateur refuse la copie (« Copie impossible ») : le script ne relit rien et toutes
les mesures sont « illisibles » (constaté au smoke de #171, le 2026-12-12).
Le presse-papiers n'est donc pas un canal fiable pour un résultat produit après une attente.

## Le mécanisme

1. Le script ouvre un récepteur local (`System.Net.HttpListener`, `http://localhost:<port libre>/`,
   port choisi par l'aide). Il répond aux requêtes préliminaires (`OPTIONS`) et pose les en-têtes
   `Access-Control-Allow-Origin` (origine de la page, ex. `http://localhost:4200`),
   `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers` et
   `Access-Control-Allow-Private-Network: true`.
2. Le programme collé mesure, retire ses sondes, puis envoie sa mesure en `fetch` POST au récepteur.
3. Chaque mesure porte un identifiant unique (`tag`) ; le script n'accepte que celui qu'il attend
   (autre tag : refus 409, mesure ignorée).
4. Repli à trois niveaux, détecté par le script lui-même :
   - niveau 1 : le récepteur reçoit la mesure ;
   - niveau 2 : sinon, le script cherche la mesure dans le presse-papiers ; c'est un dernier recours,
     pas un canal fiable : le programme n'appelle `copy()` qu'après l'envoi, donc après l'attente de
     rendu, et il peut échouer pour la même raison que l'original (un JSON au mauvais tag est ignoré) ;
   - niveau 3 : sinon seulement, le script demande de coller la ligne que le programme a affichée
     en gros dans la console.
   Les niveaux 1 et 2 sont surveillés en même temps, sans rien demander à l'utilisateur ; le niveau 3
   n'est demandé que si les deux ont échoué.
   Si le niveau 3 ne donne pas non plus la bonne mesure, le résultat est « non reçu » (jamais une valeur inventée).
5. Si l'envoi échoue côté page (réponse du récepteur illisible pour le navigateur, origine différente),
   le récepteur a pu recevoir la mesure quand même : le programme affiche donc « Réponse du script
   illisible : regarde la fenêtre PowerShell, elle te dit si la mesure est arrivée », jamais « envoi impossible »,
   et affiche le JSON en gros comme avant.

## Avertissement de collage de Chrome et d'Edge

Au premier collage dans la console F12, Chrome et Edge peuvent refuser de coller et demander de taper
`allow pasting`. La consigne par défaut de l'aide le dit toujours, sans condition : « tape allow pasting
puis Entrée (sans danger même si rien ne s'affiche), colle (Ctrl+V) puis appuie sur Entrée ». Si le
navigateur ne le demande pas, la chaîne est un texte non reconnu : la console répond par une erreur
(`SyntaxError`) sans autre effet. Un script qui écrit sa propre consigne garde cette phrase.

## Règles pour un script de smoke qui mesure

- **État de départ fixé explicitement à chaque étape** (page, connexion, données) : une mesure ne
  dépend jamais de ce que l'étape précédente a laissé.
- **Aucune consigne conditionnelle** donnée à l'utilisateur (« si ça n'a pas marché, fais X ») : le
  script détecte ce qui s'est passé et ne demande une action que si les niveaux 1 et 2 ont échoué.
- **Mesurer avant toute attente fragile** : le corps du programme attend le rendu, mesure, et ne
  fait rien d'autre qui puisse échouer avant l'envoi ; une exception devient une mesure avec
  `erreur`, pas un silence.
- **Résultat toujours relu par le script** : aucune mesure ne repose sur un constat à l'œil ou
  « à la main » quand le script peut la lire ; une mesure non reçue est un échec ou un SKIP dit
  comme tel, jamais un PASS.
- **Le programme ne modifie pas durablement la page** : toute sonde est retirée (`finally`), et tout
  élément marqué `data-mesure-sonde="<tag>"` est retiré en dernier recours.
- **Récepteur fermé quoi qu'il arrive** : `Stop-MesureRecepteur` dans un bloc `finally`.

## Où vit l'aide

Le fichier `lib-mesure-navigateur.ps1` (UTF-8 avec BOM, PowerShell 7) vit hors dépôt, dans le dossier
`smoke` du projet partagé, à côté des scripts de smoke.
Fonctions : `Start-MesureRecepteur`, `Stop-MesureRecepteur`, `New-MesureJs`, `Wait-Mesure`,
`Get-MesureNavigateur` (les trois niveaux).

## Exemple d'usage

```powershell
. "$PSScriptRoot/lib-mesure-navigateur.ps1"
$corps = @'
await new Promise(r => setTimeout(r, 500));   // attendre le rendu
const h1 = document.querySelector('h1');
return { titre: h1 ? h1.textContent.trim() : null };
'@
$recepteur = Start-MesureRecepteur -Origin 'http://localhost:4200'
try {
    $r = Get-MesureNavigateur -Recepteur $recepteur -Corps $corps -DelaiSecondes 30
    if ($null -eq $r) { throw "Mesure non reçue." }
    "Reçue par le niveau $($r.Niveau) : $($r.Mesure.titre)"
}
finally { Stop-MesureRecepteur $recepteur }
```

L'aide a été éprouvée sous PowerShell 7 sur Linux avec Node 22 pour le client, puis dans un vrai
navigateur : le 2026-12-12, le rejeu du smoke de #171 (PowerShell 7.7.1, Windows, Chrome ou Edge) a reçu
ses deux mesures au niveau 1 (récepteur), sans repli sur le presse-papiers ni collage manuel. Les niveaux 2 et 3 n'ont donc pas été exercés sous Windows (le niveau 1 a suffi).
