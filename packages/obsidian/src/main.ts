import {
  type App,
  FuzzySuggestModal,
  type MarkdownView,
  Plugin,
  type TFile,
  TFolder,
} from 'obsidian';
import {
  type BoundedSlideStateStore,
  type CarouselTheme,
  type StorageLike,
  buildCarouselMarkdownFromFiles,
  clearPersistedSlideState,
  loadPersistedSlideState,
  savePersistedSlideState,
} from '@markdown-carousel/core';
import { CarouselRenderChild } from './CarouselView.js';
import { CarouselSettingTab, DEFAULT_SETTINGS, type MarkdownCarouselSettings } from './settings.js';

function createVaultStorage(app: App): StorageLike | null {
  try {
    return {
      getItem(key: string): string | null {
        const val: unknown = app.loadLocalStorage(key);
        return typeof val === 'string' ? val : null;
      },
      setItem(key: string, value: string): void {
        app.saveLocalStorage(key, value);
      },
      removeItem(key: string): void {
        app.saveLocalStorage(key, null);
      },
    };
  } catch {
    return null;
  }
}

class FolderPickerModal extends FuzzySuggestModal<TFolder> {
  constructor(
    app: App,
    private readonly folders: TFolder[],
    private readonly onPick: (folder: TFolder) => void,
  ) {
    super(app);
    this.setPlaceholder('Choose a vault folder of images...');
  }

  override getItems(): TFolder[] {
    return this.folders;
  }

  override getItemText(folder: TFolder): string {
    return folder.path === '/' ? '/ (Vault root)' : folder.path;
  }

  override onChooseItem(folder: TFolder): void {
    this.onPick(folder);
  }
}

export default class MarkdownCarouselPlugin extends Plugin {
  override settings: MarkdownCarouselSettings = { ...DEFAULT_SETTINGS };
  private readonly slideStateStore = new Map<string, number>();
  private persistedStore: BoundedSlideStateStore = loadPersistedSlideState(null);

  override async onload(): Promise<void> {
    await this.loadSettings();
    this.persistedStore = this.settings.rememberSlidePosition
      ? loadPersistedSlideState(createVaultStorage(this.app))
      : loadPersistedSlideState(null);

    this.addSettingTab(new CarouselSettingTab(this.app, this));

    // Command: Insert carousel from vault folder
    this.addCommand({
      id: 'insert-carousel-from-folder',
      name: 'Insert carousel from vault folder',
      editorCallback: (editor, ctx) => {
        const folders = this.app.vault
          .getAllLoadedFiles()
          .filter((file): file is TFolder => file instanceof TFolder);
        new FolderPickerModal(this.app, folders, (folder) => {
          const files = folder.children.filter(
            (child): child is TFile => 'extension' in child && typeof child.extension === 'string',
          );
          const sourcePath = ctx.file?.path ?? '';
          const firstFile = files[0];
          const useWikilinks = firstFile
            ? this.app.fileManager.generateMarkdownLink(firstFile, sourcePath).startsWith('[[')
            : true;
          const items = files.map((file) => ({
            name: file.name,
            target: file.path,
          }));
          const markdown = buildCarouselMarkdownFromFiles(items, {
            useWikilinks,
          });
          if (markdown) {
            editor.replaceSelection(`${markdown}\n`);
          }
        }).open();
      },
    });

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
        undefined,
        this.persistedStore,
        () => {
          if (this.settings.rememberSlidePosition) {
            savePersistedSlideState(createVaultStorage(this.app), this.persistedStore);
          }
        },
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

  clearPersistedState(): void {
    this.persistedStore.clear();
    clearPersistedSlideState(createVaultStorage(this.app));
  }

  /**
   * Immediately updates the theme of every mounted carousel across all open notes
   * (including popout windows) without requiring the user to reopen or reload the note.
   */
  applyThemeToOpenCarousels(theme: CarouselTheme): void {
    this.app.workspace.iterateAllLeaves((leaf) => {
      leaf.view.containerEl.querySelectorAll<HTMLElement>('[data-mdc-carousel]').forEach((el) => {
        if (el.getAttribute('data-mdc-theme-override') === 'true') {
          return;
        }
        if (theme === 'auto') {
          el.removeAttribute('data-mdc-theme');
        } else {
          el.setAttribute('data-mdc-theme', theme);
        }
      });
    });
  }
}

// Re-export check to keep MarkdownView referenced safely if needed
export type { MarkdownView };
