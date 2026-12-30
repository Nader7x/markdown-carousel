import { type App, Platform, PluginSettingTab, Setting } from 'obsidian';
import type { CarouselTheme } from '@markdown-carousel/core';
import type MarkdownCarouselPlugin from './main.js';

export interface MarkdownCarouselSettings {
  loop: boolean;
  showCaptions: boolean;
  showCounter: boolean;
  enableLightbox: boolean;
  maxHeight: string;
  maxDots: number;
  resolveExternalLocalImages: boolean;
  theme: CarouselTheme;
  showFilmstrip: boolean;
  rememberSlidePosition: boolean;
}

export const DEFAULT_SETTINGS: MarkdownCarouselSettings = {
  loop: false,
  showCaptions: true,
  showCounter: true,
  enableLightbox: true,
  maxHeight: '72vh',
  maxDots: 16,
  resolveExternalLocalImages: false,
  theme: 'auto',
  showFilmstrip: false,
  rememberSlidePosition: true,
};

const THEME_LABELS: Record<CarouselTheme, string> = {
  auto: 'Auto (follow Obsidian)',
  minimal: 'Minimal',
  glass: 'Frosted glass',
  'liquid-glass': 'Liquid glass',
  'dimmed-glass': 'Dimmed glass',
  midnight: 'Midnight slate',
  aurora: 'Aurora',
  sunset: 'Sunset dusk',
  forest: 'Deep forest',
  warm: 'Warm paper',
  nord: 'Nord frost',
  contrast: 'High contrast',
};

const PREVIEW_CAPTIONS = Platform.isMobile
  ? [
      '01 — Live theme preview (tap dots or swipe)',
      '02 — Translucent blur and touch-friendly controls',
      '03 — Instant switch across open notes',
    ]
  : [
      '01 — Live theme preview (hover the dots)',
      '02 — Translucent blur and specular controls',
      '03 — Instant switch across open notes',
    ];

export class CarouselSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly plugin: MarkdownCarouselPlugin,
  ) {
    super(app, plugin);
  }

  private renderThemePreview(
    parent: HTMLElement,
    initialTheme: CarouselTheme,
  ): (theme: CarouselTheme) => void {
    const backdrop = parent.createDiv({ cls: 'mdc-settings-preview-backdrop' });
    const card = backdrop.createDiv({
      cls: 'mdc-carousel mdc-settings-preview-card',
      attr: { 'data-mdc-theme-override': 'true' },
    });

    const applyCardTheme = (theme: CarouselTheme): void => {
      if (theme === 'auto') {
        card.removeAttribute('data-mdc-theme');
      } else {
        card.setAttribute('data-mdc-theme', theme);
      }
    };
    applyCardTheme(initialTheme);

    let idx = 0;
    const header = card.createDiv({ cls: 'mdc-header' });
    const prevBtn = header.createEl('button', {
      cls: 'mdc-nav-btn',
      text: 'Previous',
      attr: { type: 'button' },
    });
    const dotsWrap = header.createDiv({ cls: 'mdc-dots' });
    const nextBtn = header.createEl('button', {
      cls: 'mdc-nav-btn',
      text: 'Next',
      attr: { type: 'button' },
    });

    const viewport = card.createDiv({ cls: 'mdc-viewport' });
    const sample = viewport.createDiv({ cls: 'mdc-settings-preview-slide' });
    const sampleTitle = sample.createDiv({ cls: 'mdc-settings-preview-title' });
    const sampleSub = sample.createDiv({ cls: 'mdc-settings-preview-sub' });

    const footer = card.createDiv({ cls: 'mdc-footer' });
    const captionEl = footer.createSpan({ cls: 'mdc-caption' });
    const meta = footer.createDiv({ cls: 'mdc-meta' });
    const counterEl = meta.createSpan({ cls: 'mdc-counter' });
    meta.createEl('button', {
      cls: 'mdc-expand-btn',
      text: '⤢',
      attr: { type: 'button', title: 'Preview expand icon' },
    });

    const dotBtns: HTMLButtonElement[] = PREVIEW_CAPTIONS.map((_, dotIdx) => {
      const btn = dotsWrap.createEl('button', {
        cls: 'mdc-dot',
        attr: { type: 'button', 'aria-label': `Preview slide ${dotIdx + 1}` },
      });
      btn.addEventListener('click', () => {
        idx = dotIdx;
        sync();
      });
      return btn;
    });

    const sync = (): void => {
      prevBtn.disabled = idx === 0;
      nextBtn.disabled = idx === PREVIEW_CAPTIONS.length - 1;
      captionEl.textContent = PREVIEW_CAPTIONS[idx] ?? '';
      counterEl.textContent = `${idx + 1} / ${PREVIEW_CAPTIONS.length}`;
      sampleTitle.textContent =
        THEME_LABELS[this.plugin.settings.theme] ?? this.plugin.settings.theme;
      sampleSub.textContent = Platform.isMobile
        ? `theme=${this.plugin.settings.theme} · Tap dots or arrows to preview`
        : `theme=${this.plugin.settings.theme} · Hover dots or click Next`;
      dotBtns.forEach((btn, dotIdx) => {
        btn.classList.toggle('mdc-dot-active', dotIdx === idx);
      });
    };

    prevBtn.addEventListener('click', () => {
      if (idx > 0) {
        idx -= 1;
        sync();
      }
    });
    nextBtn.addEventListener('click', () => {
      if (idx < PREVIEW_CAPTIONS.length - 1) {
        idx += 1;
        sync();
      }
    });

    sync();

    return (theme: CarouselTheme) => {
      applyCardTheme(theme);
      sync();
    };
  }

  override display(): void {
    const { containerEl } = this;
    containerEl.empty();

    let updatePreview: (theme: CarouselTheme) => void = () => {};

    new Setting(containerEl)
      .setName('Preview theme')
      .setDesc('Applies immediately to all open notes (overridable per block with theme=<name>).')
      .addDropdown((dropdown) => {
        (Object.keys(THEME_LABELS) as CarouselTheme[]).forEach((key) => {
          dropdown.addOption(key, THEME_LABELS[key]);
        });
        dropdown.setValue(this.plugin.settings.theme).onChange(async (value) => {
          const nextTheme = value as CarouselTheme;
          this.plugin.settings.theme = nextTheme;
          this.plugin.applyThemeToOpenCarousels(nextTheme);
          updatePreview(nextTheme);
          await this.plugin.saveSettings();
        });
      });

    updatePreview = this.renderThemePreview(containerEl, this.plugin.settings.theme);

    new Setting(containerEl)
      .setName('Loop slides')
      .setDesc('Wrap around from the last slide to the first (and vice versa).')
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.loop).onChange(async (value) => {
          this.plugin.settings.loop = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName('Show captions')
      .setDesc(
        'Display slide captions extracted from image alt text, wikilink aliases, or headings.',
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.showCaptions).onChange(async (value) => {
          this.plugin.settings.showCaptions = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName('Show slide counter')
      .setDesc('Display the compact counter (e.g. 1 / 11) in the footer.')
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.showCounter).onChange(async (value) => {
          this.plugin.settings.showCounter = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName('Enable lightbox')
      .setDesc('Allow clicking slide images or the expand button to open a full-viewport lightbox.')
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.enableLightbox).onChange(async (value) => {
          this.plugin.settings.enableLightbox = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName('Max slide height')
      .setDesc('Maximum CSS height for images inside the carousel viewport (e.g. 72vh, 520px).')
      .addText((text) =>
        text
          .setPlaceholder('72vh')
          .setValue(this.plugin.settings.maxHeight)
          .onChange(async (value) => {
            this.plugin.settings.maxHeight = value.trim() || DEFAULT_SETTINGS.maxHeight;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName('Max pagination dots')
      .setDesc('Maximum dots shown before switching to a sliding window.')
      .addText((text) =>
        text
          .setPlaceholder('16')
          .setValue(String(this.plugin.settings.maxDots))
          .onChange(async (value) => {
            const parsed = Number.parseInt(value, 10);
            if (Number.isFinite(parsed) && parsed >= 3 && parsed <= 100) {
              this.plugin.settings.maxDots = parsed;
              await this.plugin.saveSettings();
            }
          }),
      );

    new Setting(containerEl)
      .setName('Show thumbnail filmstrip')
      .setDesc(
        'Display a horizontal thumbnail strip below the carousel viewport (overridable per block with filmstrip).',
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.showFilmstrip).onChange(async (value) => {
          this.plugin.settings.showFilmstrip = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName('Remember slide position')
      .setDesc(
        'Persist active slide indices across Obsidian reloads (bounded 200-entry local storage).',
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.rememberSlidePosition).onChange(async (value) => {
          this.plugin.settings.rememberSlidePosition = value;
          if (!value) {
            this.plugin.clearPersistedState();
          }
          await this.plugin.saveSettings();
        }),
      );

    if (Platform.isDesktopApp) {
      new Setting(containerEl)
        .setName('Resolve external local images (desktop only)')
        .setDesc(
          'Opt in to lazily load absolute OS image paths outside the vault via read-only Blob URLs (max 15 MB).',
        )
        .addToggle((toggle) =>
          toggle
            .setValue(this.plugin.settings.resolveExternalLocalImages)
            .onChange(async (value) => {
              this.plugin.settings.resolveExternalLocalImages = value;
              await this.plugin.saveSettings();
            }),
        );
    }
  }
}
