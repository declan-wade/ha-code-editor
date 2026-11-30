// Token colours come from CSS variables (see style.css), so light/dark
// switching is pure CSS and needs no editor reconfiguration.

import { HighlightStyle } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";

const v = (name: string) => `var(--tok-${name})`;

export const highlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier, t.controlKeyword], color: v("keyword") },
  { tag: [t.propertyName, t.definition(t.propertyName)], color: v("property") },
  { tag: [t.string, t.special(t.string), t.regexp], color: v("string") },
  { tag: [t.number, t.bool, t.null, t.atom], color: v("atom") },
  { tag: [t.comment, t.lineComment, t.blockComment], color: v("comment"), fontStyle: "italic" },
  { tag: [t.typeName, t.className, t.labelName, t.tagName], color: v("type") },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: v("function") },
  { tag: [t.meta, t.annotation, t.processingInstruction], color: v("meta") },
  { tag: [t.variableName, t.self], color: v("variable") },
  { tag: [t.punctuation, t.separator, t.bracket], color: v("punct") },
  { tag: t.heading, color: v("keyword"), fontWeight: "bold" },
  { tag: t.link, color: v("string"), textDecoration: "underline" },
  { tag: t.invalid, color: v("invalid") },
]);
