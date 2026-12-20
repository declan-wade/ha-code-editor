import "./style.css";
import { EditorView } from "@codemirror/view";
import type { EditorState, Text } from "@codemirror/state";
import { indentMore, indentLess, toggleComment, undo, redo } from "@codemirror/commands";
import { openSearchPanel } from "@codemirror/search";
import { api, ApiError } from "./api";
import { baseExtensions, createState } from "./editor";
import { languageFor } from "./languages";
import { FileTree } from "./tree";

interface OpenDoc {
  path: string;
  state: EditorState;
  saved: Text; // document as last loaded/saved, for dirty tracking
  version: string;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const els = {
  app: $("app"),
  editor: $("editor"),
  fileName: $("file-name"),
  dirty: $("dirty"),
  status: $("status"),
  save: $<HTMLButtonElement>("save"),
  openFiles: $("open-files"),
  scrim: $("scrim"),
};

const LAST_KEY = "code-editor:last-file";
const docs = new Map<string, OpenDoc>();
let current: OpenDoc | null = null;
let saving = false;

const base = baseExtensions(() => void save(), () => updateDirty());
const view = new EditorView({ parent: els.editor, state: createState("", base, []) });
view.contentDOM.setAttribute("aria-label", "File content");
// Nothing open yet: the editor is hidden by CSS until a file is opened.
els.editor.classList.add("empty");

const tree = new FileTree($("tree"), (path) => void open(path));

// ---- helpers --------------------------------------------------------------

function isDirty(d: OpenDoc): boolean {
  const state = d === current ? view.state : d.state;
  return !state.doc.eq(d.saved);
}

let statusTimer = 0;
function setStatus(msg: string, kind: "info" | "error" = "info", sticky = false) {
  els.status.textContent = msg;
  els.status.dataset.kind = kind;
  clearTimeout(statusTimer);
  if (!sticky && msg) statusTimer = window.setTimeout(() => (els.status.textContent = ""), 3000);
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function updateDirty() {
  const dirty = current ? isDirty(current) : false;
  els.dirty.hidden = !dirty;
  els.save.disabled = !current || !dirty || saving;
  renderOpenFiles();
}

function setDrawer(open: boolean) {
  els.app.classList.toggle("drawer-open", open);
}

function isNarrow() {
  return window.matchMedia("(max-width: 800px)").matches;
}

// ---- open / close / save -------------------------------------------------

async function open(path: string) {
  if (current?.path === path) {
    if (isNarrow()) setDrawer(false);
    return;
  }
  let doc = docs.get(path);
  if (!doc) {
    setStatus("Opening...", "info", true);
    try {
      const [fc, lang] = await Promise.all([api.read(path), languageFor(path)]);
      const state = createState(fc.content, base, lang);
      doc = { path, state, saved: state.doc, version: fc.version };
      docs.set(path, doc);
      setStatus("");
    } catch (e) {
      setStatus(`Can't open ${path}: ${errMsg(e)}`, "error");
      return;
    }
  }
  if (current) current.state = view.state;
  current = doc;
  view.setState(doc.state);
  els.editor.classList.remove("empty");
  els.fileName.textContent = path;
  els.fileName.title = path;
  document.title = `${path.split("/").pop()} - Code Editor`;
  tree.setActive(path);
  try { localStorage.setItem(LAST_KEY, path); } catch { /* storage unavailable */ }
  updateDirty();
  if (isNarrow()) setDrawer(false);
  else view.focus();
}

function close(path: string) {
  const doc = docs.get(path);
  if (!doc) return;
  if (isDirty(doc) && !confirm(`Discard unsaved changes to ${path}?`)) return;
  docs.delete(path);
  if (current === doc) {
    current = null;
    const next = [...docs.keys()].pop();
    if (next) {
      void open(next);
    } else {
      view.setState(createState("", base, []));
      els.editor.classList.add("empty");
      els.fileName.textContent = "No file open";
      document.title = "Code Editor";
      tree.setActive(null);
    }
  }
  updateDirty();
}

async function save(force = false) {
  const doc = current;
  if (!doc || saving || (!force && !isDirty(doc))) return;
  saving = true;
  updateDirty();
  const content = view.state.doc;
  try {
    const res = await api.save(doc.path, content.toString(), force ? "0" : doc.version);
    doc.version = res.version;
    doc.saved = content;
    setStatus("Saved");
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) {
      saving = false;
      if (confirm(`${doc.path} was changed outside the editor since you opened it.\n\nOK: overwrite it with your version.\nCancel: keep editing (nothing saved).`)) {
        return save(true);
      }
      setStatus("Not saved: file changed on disk", "error", true);
    } else {
      setStatus(`Save failed: ${errMsg(e)}`, "error", true);
    }
  } finally {
    saving = false;
    updateDirty();
  }
}

function renderOpenFiles() {
  els.openFiles.replaceChildren();
  for (const doc of docs.values()) {
    const row = document.createElement("div");
    row.className = "open-file" + (doc === current ? " active" : "");
    const name = document.createElement("button");
    name.className = "open-file-name";
    name.textContent = (isDirty(doc) ? "● " : "") + doc.path;
    name.title = doc.path;
    name.onclick = () => void open(doc.path);
    const x = document.createElement("button");
    x.className = "icon-btn small";
    x.setAttribute("aria-label", `Close ${doc.path}`);
    x.textContent = "×";
    x.onclick = () => close(doc.path);
    row.append(name, x);
    els.openFiles.append(row);
  }
}

async function createEntry(dir: boolean) {
  const parent = tree.selectedDir();
  const label = dir ? "New folder name" : "New file name";
  const name = prompt(`${label}${parent ? ` (in ${parent}/)` : ""}:`)?.trim();
  if (!name) return;
  const path = parent ? `${parent}/${name}` : name;
  try {
    await api.create(path, dir);
    await tree.refresh(parent);
    if (!dir) await open(path);
  } catch (e) {
    setStatus(`Can't create ${path}: ${errMsg(e)}`, "error");
  }
}

// ---- wiring --------------------------------------------------------------

els.save.onclick = () => void save();
$("toggle-files").onclick = () => setDrawer(!els.app.classList.contains("drawer-open"));
els.scrim.onclick = () => setDrawer(false);
$("refresh").onclick = () => void tree.refresh();
$("new-file").onclick = () => void createEntry(false);
$("new-folder").onclick = () => void createEntry(true);

// Mobile key bar. pointerdown is cancelled so the editor keeps focus and the
// on-screen keyboard stays open.
const keyCommands: Record<string, (v: EditorView) => boolean> = {
  indent: indentMore,
  dedent: indentLess,
  comment: toggleComment,
  undo,
  redo,
  find: openSearchPanel,
};
const keybar = $("keybar");
keybar.addEventListener("pointerdown", (e) => e.preventDefault());
keybar.addEventListener("click", (e) => {
  const cmd = (e.target as HTMLElement).closest<HTMLElement>("[data-cmd]")?.dataset.cmd;
  if (cmd && current) {
    keyCommands[cmd]?.(view);
    if (cmd !== "find") view.focus();
  }
});

// Ctrl/Cmd+S anywhere on the page, not just inside the editor.
window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    void save();
  }
});

window.addEventListener("beforeunload", (e) => {
  if ([...docs.values()].some(isDirty)) e.preventDefault();
});

// Track the visual viewport so the layout shrinks above the on-screen
// keyboard (iOS ignores interactive-widget).
const vv = window.visualViewport;
if (vv) {
  const sync = () => document.documentElement.style.setProperty("--vvh", `${vv.height}px`);
  vv.addEventListener("resize", sync);
  sync();
}

// ---- start ---------------------------------------------------------------

// Font size from the add-on options overrides the stylesheet default
// (including the 16px touch default). Failure just keeps the default.
async function applySettings() {
  try {
    const s = await api.settings();
    if (s.fontSize) {
      document.documentElement.style.setProperty("--editor-font-size", `${s.fontSize}px`);
      view.requestMeasure();
    }
  } catch { /* keep defaults */ }
}

void (async () => {
  await Promise.all([applySettings(), tree.refresh()]);
  let last: string | null = null;
  try { last = localStorage.getItem(LAST_KEY); } catch { /* storage unavailable */ }
  if (last) await open(last);
  else if (isNarrow()) setDrawer(true);
})();
