import type { CompletionContext, CompletionResult } from "@codemirror/autocomplete";

// Home Assistant's custom YAML tags.
const tags = [
  { label: "!include", detail: "file", info: "Include another YAML file" },
  { label: "!include_dir_list", detail: "dir", info: "Each file in the directory becomes a list item" },
  { label: "!include_dir_named", detail: "dir", info: "Mapping of filename to file content" },
  { label: "!include_dir_merge_list", detail: "dir", info: "Merge all files' lists into one list" },
  { label: "!include_dir_merge_named", detail: "dir", info: "Merge all files' mappings into one mapping" },
  { label: "!secret", detail: "name", info: "Value from secrets.yaml" },
  { label: "!env_var", detail: "name", info: "Value of an environment variable" },
  { label: "!input", detail: "name", info: "Blueprint input" },
];

export function haYamlTags(ctx: CompletionContext): CompletionResult | null {
  const word = ctx.matchBefore(/![\w]*/);
  if (!word || (word.from === word.to && !ctx.explicit)) return null;
  return {
    from: word.from,
    options: tags.map((t) => ({ ...t, type: "keyword", apply: t.label + " " })),
    validFor: /^![\w]*$/,
  };
}
