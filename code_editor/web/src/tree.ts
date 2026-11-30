// Lazily-loaded file tree. Directories are fetched when first expanded.

import { api, type Entry } from "./api";

export class FileTree {
  private expanded = new Set<string>([""]);
  private children = new Map<string, Entry[]>();
  private active: string | null = null;
  private selected = ""; // directory new files are created in

  constructor(private root: HTMLElement, private onOpen: (path: string) => void) {
    root.addEventListener("click", (e) => this.handleClick(e));
  }

  selectedDir(): string {
    return this.selected;
  }

  setActive(path: string | null) {
    this.active = path;
    if (path) {
      // Expand ancestors so the open file is visible.
      const parts = path.split("/");
      for (let i = 1; i < parts.length; i++) this.expanded.add(parts.slice(0, i).join("/"));
      void this.loadMissing().then(() => this.render());
    } else {
      this.render();
    }
  }

  async refresh(dir?: string) {
    if (dir === undefined) this.children.clear();
    else this.children.delete(dir);
    await this.loadMissing();
    this.render();
  }

  private async loadMissing() {
    const missing = [...this.expanded].filter((d) => !this.children.has(d));
    await Promise.all(
      missing.map(async (d) => {
        try {
          this.children.set(d, await api.list(d));
        } catch {
          this.expanded.delete(d);
        }
      }),
    );
  }

  private async handleClick(e: Event) {
    const item = (e.target as HTMLElement).closest<HTMLElement>("[data-path]");
    if (!item) return;
    const path = item.dataset.path!;
    if (item.dataset.dir === "1") {
      this.selected = path;
      if (this.expanded.has(path)) this.expanded.delete(path);
      else this.expanded.add(path);
      await this.loadMissing();
      this.render();
    } else {
      this.selected = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
      this.onOpen(path);
    }
  }

  private render() {
    const frag = document.createDocumentFragment();
    this.renderDir("", 0, frag);
    this.root.replaceChildren(frag);
  }

  private renderDir(dir: string, depth: number, into: Node) {
    for (const e of this.children.get(dir) ?? []) {
      const btn = document.createElement("button");
      btn.className = "tree-item" + (e.dir ? " dir" : "") + (e.path === this.active ? " active" : "");
      btn.dataset.path = e.path;
      if (e.dir) {
        btn.dataset.dir = "1";
        btn.classList.toggle("open", this.expanded.has(e.path));
        btn.classList.toggle("selected", this.selected === e.path);
      }
      btn.style.setProperty("--pl", `${depth * 16}px`);
      btn.textContent = e.name;
      btn.title = e.path;
      into.appendChild(btn);
      if (e.dir && this.expanded.has(e.path)) this.renderDir(e.path, depth + 1, into);
    }
  }
}
