import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ErrorContext, ErrorService } from "./error.service";
import { Icon } from "../../shared/ui/icon/icon";
import { Router } from "@angular/router";
import { VariantConfigurationService } from "./variant-configuration.service";
import { AuthService } from "../authentication/auth.service";
import { PAGE_RELOADER } from "../page/page-reloader";
import { ErrorVariantConfig } from "./error-variant-config";

// La session est perdue (jeton ou socket) et rien ne la relance : seul un chargement complet redemande un jeton et rouvre la socket (US-ANG-001 CA-26, CA-37).
const LOST_SESSION_VARIANTS: ReadonlySet<ErrorContext['variant']> = new Set(['session-replaced', 'connection-lost', 'invalid-credentials']);

@Component({
    selector: 'app-error-page',
    templateUrl: './error-page.html',
    styleUrl: './error-page.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Icon]
})
export class ErrorPage {
    private readonly errorService = inject(ErrorService);
    private readonly variantConfigurationService = inject(VariantConfigurationService);
    private readonly router = inject(Router);
    private readonly authService = inject(AuthService);
    private readonly pageReloader = inject(PAGE_RELOADER);
    readonly error = this.errorService.currentError;

    reloadsOnClick(variant: ErrorContext['variant']): boolean {
        return LOST_SESSION_VARIANTS.has(variant);
    }

    onBarButtonClick(variant: ErrorContext['variant']): void {
        if (this.reloadsOnClick(variant))
            this.pageReloader.reloadFromRoot();
        else
            this.goHome();
    }

    goHome(): void {
        if (this.authService.isReady())
            this.errorService.clearError();
        this.router.navigate(['/']);
    }

    configFor(variant: ErrorContext['variant']): ErrorVariantConfig {
        return this.variantConfigurationService.configFor(variant);
    }
}