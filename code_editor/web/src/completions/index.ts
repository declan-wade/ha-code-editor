// Completion registry. Each language id maps to a list of completion
// sources; languages.ts attaches them to the language via languageData so
// they only run inside that language. Add new sources here (for example,
// entity ids fetched from Home Assistant, or schema-driven key completion).

import type { CompletionSource } from "@codemirror/autocomplete";
import { haYamlTags } from "./homeassistant";

const registry: Record<string, CompletionSource[]> = {
  yaml: [haYamlTags],
};

export function completionSourcesFor(lang: string): CompletionSource[] {
  return registry[lang] ?? [];
}
