package main

import (
	"bytes"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode/utf8"
)

// MaxFileSize is the largest file the editor will open or save.
const MaxFileSize = 5 << 20

var (
	ErrOutsideRoot = errors.New("path is outside the config directory")
	ErrNotText     = errors.New("file is not a text file")
	ErrTooLarge    = errors.New("file is too large to edit")
	ErrConflict    = errors.New("file changed on disk since it was opened")
	ErrExists      = errors.New("path already exists")
)

// FileStore resolves editor paths (always relative, slash-separated) to
// locations inside root and refuses anything that escapes it, including
// via symlinks.
type FileStore struct {
	root   string
	hidden map[string]bool
}

type Entry struct {
	Name string `json:"name"`
	Path string `json:"path"`
	Dir  bool   `json:"dir"`
	Size int64  `json:"size,omitempty"`
}

type FileContent struct {
	Path    string `json:"path"`
	Content string `json:"content"`
	// Version is the modification time in nanoseconds. The client sends it
	// back on save so concurrent edits are detected instead of overwritten.
	Version int64 `json:"version,string"`
}

func NewFileStore(root string, hidden []string) (*FileStore, error) {
	abs, err := filepath.Abs(root)
	if err != nil {
		return nil, err
	}
	abs, err = filepath.EvalSymlinks(abs)
	if err != nil {
		return nil, err
	}
	h := make(map[string]bool, len(hidden))
	for _, n := range hidden {
		h[n] = true
	}
	return &FileStore{root: abs, hidden: h}, nil
}

func (s *FileStore) Root() string { return s.root }

// resolve maps a client path to an absolute path inside root. The final
// element may not exist yet (for create); every existing ancestor is
// checked after symlink resolution.
func (s *FileStore) resolve(p string) (string, error) {
	clean := filepath.Clean("/" + filepath.FromSlash(p))
	full := filepath.Join(s.root, clean)

	real, err := filepath.EvalSymlinks(full)
	if errors.Is(err, fs.ErrNotExist) {
		parent, perr := filepath.EvalSymlinks(filepath.Dir(full))
		if perr != nil {
			return "", perr
		}
		real = filepath.Join(parent, filepath.Base(full))
	} else if err != nil {
		return "", err
	}
	if real != s.root && !strings.HasPrefix(real, s.root+string(filepath.Separator)) {
		return "", ErrOutsideRoot
	}
	return full, nil
}

func (s *FileStore) rel(full string) string {
	r, _ := filepath.Rel(s.root, full)
	if r == "." {
		return ""
	}
	return filepath.ToSlash(r)
}

// List returns the direct children of a directory, folders first.
func (s *FileStore) List(p string) ([]Entry, error) {
	dir, err := s.resolve(p)
	if err != nil {
		return nil, err
	}
	des, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	out := make([]Entry, 0, len(des))
	for _, de := range des {
		if s.hidden[de.Name()] {
			continue
		}
		full := filepath.Join(dir, de.Name())
		info, err := os.Stat(full) // follows symlinks
		if err != nil {
			continue
		}
		if _, err := s.resolve(s.rel(full)); err != nil {
			continue // symlink pointing outside root
		}
		e := Entry{Name: de.Name(), Path: s.rel(full), Dir: info.IsDir()}
		if !e.Dir {
			e.Size = info.Size()
		}
		out = append(out, e)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Dir != out[j].Dir {
			return out[i].Dir
		}
		return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name)
	})
	return out, nil
}

func (s *FileStore) Read(p string) (*FileContent, error) {
	full, err := s.resolve(p)
	if err != nil {
		return nil, err
	}
	info, err := os.Stat(full)
	if err != nil {
		return nil, err
	}
	if info.IsDir() {
		return nil, ErrNotText
	}
	if info.Size() > MaxFileSize {
		return nil, ErrTooLarge
	}
	data, err := os.ReadFile(full)
	if err != nil {
		return nil, err
	}
	if !isText(data) {
		return nil, ErrNotText
	}
	return &FileContent{Path: s.rel(full), Content: string(data), Version: info.ModTime().UnixNano()}, nil
}

// Write saves content. If version is non-zero and the file's current
// version differs, ErrConflict is returned and nothing is written.
func (s *FileStore) Write(p, content string, version int64) (*FileContent, error) {
	if len(content) > MaxFileSize {
		return nil, ErrTooLarge
	}
	full, err := s.resolve(p)
	if err != nil {
		return nil, err
	}
	info, err := os.Stat(full)
	if err != nil {
		return nil, err
	}
	if info.IsDir() {
		return nil, ErrNotText
	}
	if version != 0 && info.ModTime().UnixNano() != version {
		return nil, ErrConflict
	}
	if err := atomicWrite(full, []byte(content), info.Mode().Perm()); err != nil {
		return nil, err
	}
	info, err = os.Stat(full)
	if err != nil {
		return nil, err
	}
	return &FileContent{Path: s.rel(full), Content: content, Version: info.ModTime().UnixNano()}, nil
}

// Create makes an empty file, or a directory when dir is true.
func (s *FileStore) Create(p string, dir bool) (*Entry, error) {
	if strings.Trim(p, "/") == "" {
		return nil, fmt.Errorf("a name is required")
	}
	full, err := s.resolve(p)
	if err != nil {
		return nil, err
	}
	if _, err := os.Lstat(full); err == nil {
		return nil, ErrExists
	}
	if dir {
		if err := os.Mkdir(full, 0o755); err != nil {
			return nil, err
		}
	} else {
		f, err := os.OpenFile(full, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o644)
		if err != nil {
			return nil, err
		}
		f.Close()
	}
	return &Entry{Name: filepath.Base(full), Path: s.rel(full), Dir: dir}, nil
}

// atomicWrite writes to a temp file in the same directory and renames it
// over the target, so a crash mid-save never leaves a truncated config.
// The target path is written through: if it is a symlink, the link target
// is replaced, not the link.
func atomicWrite(path string, data []byte, perm fs.FileMode) error {
	if real, err := filepath.EvalSymlinks(path); err == nil {
		path = real
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), ".code-editor-*")
	if err != nil {
		return err
	}
	name := tmp.Name()
	defer os.Remove(name)
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Sync(); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	if err := os.Chmod(name, perm); err != nil {
		return err
	}
	return os.Rename(name, path)
}

func isText(b []byte) bool {
	sample := b
	if len(sample) > 8000 {
		sample = sample[:8000]
	}
	if bytes.IndexByte(sample, 0) >= 0 {
		return false
	}
	return utf8.Valid(b)
}
