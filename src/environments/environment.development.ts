// Valeurs de développement local : non secrètes, alignées sur le hub (quiz-live-server).
// Le hub seede l'utilisateur « admin » ; son mot de passe vient de ADMIN_PASSWORD dans le .env local du hub,
// à fixer à la même valeur que ci-dessous (convention hors code : rien ne la garantit).
// Remplace environment.ts via fileReplacements (configuration "development" d'angular.json).
export const environment = {
  username: 'admin',
  password: 'dev-password',
  // Le navigateur ne parle qu'à `ng serve`, dont le proxy (proxy.conf.json) relaie /api, /uploads et /ws vers le hub en TLS (US-ANG-013).
  wsUrl: 'ws://localhost:4200/ws',
  // L'adresse du hub telle qu'affichée (PORT=3000 par défaut), et non celle du proxy.
  hubAddress: 'localhost:3000',
};
