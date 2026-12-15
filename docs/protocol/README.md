# Protocole du hub

`messages.json` est la **copie** des messages de référence publiés par le hub
(`docs/protocol/messages.json` de `main` de `ODehel/quiz-live-server`). Ne l'éditez pas à la main.

- Le job `protocol` de la CI compare cette copie au fichier de `main` du hub : un écart fait rougir la CI.
- `src/app/core/websocket/hub-protocol.spec.ts` rejoue chaque message que le hub envoie à l'admin dans l'application.
- Mise à jour : copier le fichier du hub à cette place, puis lancer `npm test` et adapter l'application ou la spec à ce qui a changé.
