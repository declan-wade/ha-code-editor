# Code Editor

A lightweight editor for your Home Assistant configuration files, opened from
the sidebar through ingress. Built on CodeMirror 6.

## Use

- Open the file list with the menu button (always visible on wide screens).
- Save with the Save button or Ctrl/Cmd+S.
- On touch devices a key bar gives Tab, outdent, comment toggle, undo, redo
  and find, since phone keyboards lack them.
- Several files can be open at once; unsaved files are marked with a dot.
- If a file changes on disk after you opened it (for example from the UI or
  another editor), saving asks before overwriting it.

## Options

- `hidden`: names hidden from the file list (matched against each file or
  folder name, at any depth).
- `font_size`: editor font size in pixels (8 to 32). Leave it unset to use
  the default: 14 on desktop, 16 on touch devices. On iPhone and iPad, a
  size below 16 makes the page zoom in when the editor gets focus.

## Access

The add-on only answers requests coming through Home Assistant ingress, so
it is reachable only by signed-in Home Assistant users with access to
add-on panels. It can read and write anything in the configuration folder.
