import { Injectable } from "@angular/core";
import { ErrorContext } from "./error.service";
import { ErrorVariantConfig } from "./error-variant-config";

// Chaque variante a le même gabarit : un titre en deux segments, le second coloré.
function variantConfig(icon: string, eyebrow: string, title: string, coloredTitle: string, message: string): ErrorVariantConfig {
    return {
        icon,
        eyebrow,
        titleSegments: [{ content: title }, { content: coloredTitle, colored: true }],
        message
    };
}

const VARIANT_CONFIGS: Record<ErrorContext['variant'], ErrorVariantConfig> = {
    "not-found": variantConfig(
        "map-pin-off",
        "Erreur 404",
        "Cette page n'existe ",
        "pas (encore)",
        "Le lien que vous avez suivi est cassé ou la ressource a été supprimée. Vérifiez l'URL ou retournez à l'accueil pour repartir d'un endroit connu."
    ),
    "connection-lost": variantConfig(
        "wifi-off",
        "Connexion perdue",
        "Le hub ",
        "ne répond plus",
        "L'application n'arrive plus à communiquer avec le serveur Quiz Buzzer. Cela peut être un problème temporaire de réseau ou un redémarrage du hub."
    ),
    "invalid-credentials": variantConfig(
        "shield-x",
        "Authentification refusée",
        "Identifiants ",
        "invalides",
        "L'application n'a pas pu se connecter au serveur Quiz Buzzer. Les identifiants ne sont pas corrects."
    ),
    "session-replaced": variantConfig(
        "app-window",
        "Session remplacée",
        "Un autre onglet a ",
        "pris la main",
        "Votre session a été ouverte dans un autre onglet. Fermez celui-ci ou rechargez la page pour reprendre la main."
    ),
    "server-error": variantConfig(
        "server-crash",
        "Erreur 500 · Serveur",
        "Le serveur a ",
        "rencontré un problème",
        "Une erreur inattendue s'est produite côté hub. Ce n'est pas un problème lié à votre action — l'incident a été enregistré dans les logs et peut être consulté pour diagnostic."
    ),
    "game-corrupted": variantConfig(
        "octagon-alert",
        "Incident critique",
        "Cette partie est ",
        "corrompue",
        "L'état de la partie « Soirée découverte du monde » est devenu incohérent et ne peut pas être restauré. Cela peut arriver suite à un crash du hub ou une déconnexion prolongée. Les scores enregistrés jusqu'ici sont conservés en sécurité."
    )
};

@Injectable({ providedIn: 'root' })
export class VariantConfigurationService {
    configFor(variant: ErrorContext['variant']): ErrorVariantConfig {
        return VARIANT_CONFIGS[variant];
    }
}