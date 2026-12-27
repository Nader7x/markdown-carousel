export class App {}

export class MarkdownRenderChild {
  containerEl: HTMLElement;
  constructor(containerEl: HTMLElement) {
    this.containerEl = containerEl;
  }
  onload(): void {}
  onunload(): void {}
}

export const MarkdownRenderer = {
  render: async (_app: unknown, markdown: string, el: HTMLElement): Promise<void> => {
    const match = markdown.match(/!\[([^\]]*)\]\(([^)]+)\)/);
    if (match) {
      const img = document.createElement('img');
      img.alt = match[1] ?? '';
      img.src = match[2] ?? '';
      el.appendChild(img);
    } else {
      el.textContent = markdown;
    }
  },
};

export const Platform = {
  isDesktopApp: true,
  isMobile: false,
};

export class Plugin {}
export class PluginSettingTab {}
export class Setting {}
export class FuzzySuggestModal {}
export class MarkdownView {}
