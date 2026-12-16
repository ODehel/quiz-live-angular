interface TitleSegment {
    content: string;
    colored?: boolean;
}

export interface ErrorVariantConfig {
    icon: string;
    eyebrow: string;
    titleSegments: TitleSegment[];
    message: string;
}
