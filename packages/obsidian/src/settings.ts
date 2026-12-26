import { App, PluginSettingTab, Setting } from 'obsidian';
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
}

export const DEFAULT_SETTINGS: MarkdownCarouselSettings = {
  loop: false,
  showCaptions: true,
  showCounter: true,
  enableLightbox: true,
  maxHeight: '72vh',
  maxDots: 16,
  resolveExternalLocalImages: true,
  theme: 'auto',
};

export class CarouselSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly plugin: MarkdownCarouselPlugin,
  ) {
    super(app, plugin);
  }

  override display(): void {
    const { containerEl } = this;
    containerEl.empty();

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
      .setDesc('Display slide captions extracted from image alt text, wikilink aliases, or headings.')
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
      .setName('Preview theme')
      .setDesc('Visual theme preset for carousel preview panes (overridable per block with theme=<name>).')
      .addDropdown((dropdown) =>
        dropdown
          .addOption('auto', 'Auto (Follow Obsidian)')
          .addOption('minimal', 'Minimal')
          .addOption('glass', 'Glass')
          .addOption('midnight', 'Midnight')
          .addOption('warm', 'Warm Paper')
          .addOption('contrast', 'High Contrast')
          .setValue(this.plugin.settings.theme)
          .onChange(async (value) => {
            this.plugin.settings.theme = value as CarouselTheme;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName('Resolve external local images (Desktop only)')
      .setDesc('Lazily load absolute OS image paths located outside the vault via Blob URLs.')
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
