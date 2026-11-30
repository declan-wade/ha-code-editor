// When lines wrap (always on, for narrow screens), continuation rows are
// indented to the line's own indentation plus two columns, so wrapped YAML
// keeps its visual structure instead of falling back to column 0.

import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

const cache = new Map<number, Decoration>();
function lineDeco(cols: number): Decoration {
  let d = cache.get(cols);
  if (!d) {
    d = Decoration.line({
      attributes: { style: `padding-left: calc(${cols + 2}ch + 6px); text-indent: -${cols + 2}ch` },
    });
    cache.set(cols, d);
  }
  return d;
}

function build(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const tabSize = view.state.tabSize;
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to; ) {
      const line = view.state.doc.lineAt(pos);
      let cols = 0;
      for (let i = 0; i < line.text.length; i++) {
        const ch = line.text[i];
        if (ch === " ") cols++;
        else if (ch === "\t") cols += tabSize - (cols % tabSize);
        else break;
      }
      // List items ("- key: value") wrap under the content, not the dash.
      const rest = line.text.slice(cols);
      if (rest.startsWith("- ")) cols += 2;
      builder.add(line.from, line.from, lineDeco(cols));
      pos = line.to + 1;
    }
  }
  return builder.finish();
}

export const wrapIndent = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = build(view);
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || u.geometryChanged) this.decorations = build(u.view);
    }
  },
  { decorations: (v) => v.decorations },
);
