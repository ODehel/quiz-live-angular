# Buzz'O'Live : méthode de travail

Détail complet : `docs/method/WORKFLOW.md` (source de vérité, copie identique dans chaque dépôt).

## Rôles
- Claude fait le code, les tests et les docs, crée la branche, commit, pousse et ouvre la PR.
- Olivier relit la PR, la fusionne en squash et lance les smoke tests. Il ne code pas.

## Une session = un commit
Le titre de la session est le titre du commit et de la PR.
Branche `session/<titre-du-commit>`, sans parenthèses (ex. `session/test-questions-list-page-beyond-total`).

## Ouverture
`git status` et `git log -5`. Arbre non propre ou branche autre que `main` : stop et le dire.
Puis branche de session. Script : `scripts/session-open.ps1` (lecture seule).

## Les deux temps de validation
- **Porte 1 (cadrage)** : proposée par Claude, ≤ 10 lignes. Rien d'écrit avant l'accord.
  Écran touché : la maquette est la cible visuelle ; les écarts sont listés et tranchés par Olivier.
- **Revue de PR** : Claude ouvre la PR (résumé par fichier, vérifications, points à challenger,
  « ce que j'aurais pu faire autrement et pourquoi j'ai tranché ainsi », et, pour un écran,
  la capture côte à côte application / maquette). Puis il s'arrête :
  la fusion est faite par Olivier uniquement.

## Règles git
- Staging fichier par fichier, jamais `git add .`.
- Pas de force push, pas de commit direct sur `main`, jamais de fusion de PR par Claude.
- Un seul commit par session (la PR est fusionnée en squash).

## Smoke tests
Claude écrit un bloc PowerShell, Olivier le lance, la sortie va dans
`smoke-test-summary.txt` que Claude lit puis supprime.

## Revue automatique des PR
Informative (décision #341, calquée sur le hub, #261 et #274) : `.github/workflows/review.yml` lance Claude (Sonnet 5.5) sur chaque PR non brouillon vers `main`,
avec la grille de `.claude/REVIEW.md`. Il écrit une synthèse (une ligne par principe), que le workflow publie, et des commentaires en ligne ; il n'approuve ni ne bloque.
- Sans synthèse publiée, le job échoue (`scripts/review-guard.mjs`, prouvé par `npm run test:review`). C'est le cas attendu d'une PR qui modifie `review.yml` : l'action ne la relit pas.
- Exigence permanente : le secret `CLAUDE_CODE_OAUTH_TOKEN` du dépôt (abonnement Claude d'Olivier, `claude setup-token`) et l'application GitHub Claude installée.
- La grille est lue sur la branche de base : une PR qui la modifie est relue avec l'ancienne. La changer est une décision (`docs/decisions/DECISIONS.md`).
- Elle tient lieu de revue indépendante : la session lit la synthèse publiée sur sa PR et règle chaque constat dans la même PR (correction, dette nommée ou désaccord argumenté), jamais en affaiblissant la grille.

## Le réel fait foi
Le handoff (`docs/sessions/`) est une hypothèse. On le confronte à l'état réel à chaque
ouverture ; en cas d'écart, le réel gagne.

## Conventions de commit
`feat` (atteignable en prod), `fix` (correction), `chore` (code dormant, outillage),
`refactor` (comportement inchangé), `test` (tests ou références de test seuls, aucun code de production touché ; un commit qui touche du code de production n'est jamais `test`),
`docs` (documentation seule).
Description à l'impératif, capacité observable, jamais le mécanisme.
