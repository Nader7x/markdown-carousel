import { Plugin } from 'obsidian';
import { CarouselRenderChild } from './CarouselView.js';
import {
  CarouselSettingTab,
  DEFAULT_SETTINGS,
  type MarkdownCarouselSettings,
} from './settings.js';

export default class MarkdownCarouselPlugin extends Plugin {
  override settings: MarkdownCarouselSettings = { ...DEFAULT_SETTINGS };
  private readonly slideStateStore = new Map<string, number>();

  override async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new CarouselSettingTab(this.app, this));

    // Zero-interference contract: register ONLY the `carousel` code block processor.
    this.registerMarkdownCodeBlockProcessor('carousel', (source, el, ctx) => {
      // Recursion guard: if a slide contains a nested `carousel` fence, render it as
      // a plain code block instead of spawning another CarouselRenderChild.
      if (el.closest('.mdc-carousel, .mdc-slide-render-host')) {
        const pre = el.createEl('pre');
        pre.createEl('code', { cls: 'language-carousel', text: source });
        return;
      }

      const sectionInfo = ctx.getSectionInfo(el);
      const ordinal = sectionInfo ? sectionInfo.lineStart : 0;
      const child = new CarouselRenderChild(
        el,
        this.app,
        source,
        ctx.sourcePath,
        this.settings,
        this.slideStateStore,
        ordinal,
      );
      ctx.addChild(child);
    });
  }

  override onunload(): void {
    this.slideStateStore.clear();
  }

  async loadSettings(): Promise<void> {
    const loaded = (await this.loadData()) as Partial<MarkdownCarouselSettings> | null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded ?? {});
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
