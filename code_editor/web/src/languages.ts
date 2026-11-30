// Maps file names to CodeMirror language support. YAML is bundled with the
// main chunk; everything else is loaded on demand so the initial download
// stays small.

import type { Extension } from "@codemirror/state";
import { LanguageSupport, StreamLanguage, type Language } from "@codemirror/language";
import { yaml } from "@codemirror/lang-yaml";
import { completionSourcesFor } from "./completions";

type Loader = () => Promise<LanguageSupport | Language>;

interface LangDef {
  id: string;
  match: RegExp;
  load: Loader;
}

const langs: LangDef[] = [
  { id: "yaml", match: /\.ya?ml$/i, load: async () => yaml() },
  { id: "json", match: /\.json$|(^|\/)\.storage\//i, load: async () => (await import("@codemirror/lang-json")).json() },
  { id: "python", match: /\.py$/i, load: async () => (await import("@codemirror/lang-python")).python() },
  { id: "markdown", match: /\.(md|markdown)$/i, load: async () => (await import("@codemirror/lang-markdown")).markdown() },
  { id: "javascript", match: /\.(js|mjs|cjs|ts)$/i, load: async () => (await import("@codemirror/lang-javascript")).javascript({ typescript: true }) },
  { id: "css", match: /\.css$/i, load: async () => (await import("@codemirror/lang-css")).css() },
  { id: "shell", match: /\.(sh|bash)$/i, load: async () => StreamLanguage.define((await import("@codemirror/legacy-modes/mode/shell")).shell) },
  { id: "jinja", match: /\.(jinja2?|j2)$/i, load: async () => StreamLanguage.define((await import("@codemirror/legacy-modes/mode/jinja2")).jinja2) },
  { id: "ini", match: /\.(conf|ini|cfg|toml)$/i, load: async () => StreamLanguage.define((await import("@codemirror/legacy-modes/mode/properties")).properties) },
];

export function languageId(path: string): string | null {
  return langs.find((l) => l.match.test(path))?.id ?? null;
}

export async function languageFor(path: string): Promise<Extension> {
  const def = langs.find((l) => l.match.test(path));
  if (!def) return [];
  const loaded = await def.load();
  const language = loaded instanceof LanguageSupport ? loaded.language : loaded;
  const sources = completionSourcesFor(def.id);
  return [
    loaded,
    sources.map((autocomplete) => language.data.of({ autocomplete })),
  ];
}
