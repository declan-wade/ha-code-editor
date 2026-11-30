package main

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func newStore(t *testing.T) (*FileStore, string) {
	t.Helper()
	dir := t.TempDir()
	root := filepath.Join(dir, "config")
	if err := os.Mkdir(root, 0o755); err != nil {
		t.Fatal(err)
	}
	os.WriteFile(filepath.Join(dir, "secret.txt"), []byte("outside"), 0o644)
	os.WriteFile(filepath.Join(root, "configuration.yaml"), []byte("homeassistant:\n"), 0o644)
	os.Mkdir(filepath.Join(root, ".git"), 0o755)
	s, err := NewFileStore(root, []string{".git"})
	if err != nil {
		t.Fatal(err)
	}
	return s, dir
}

func TestTraversalRejected(t *testing.T) {
	s, dir := newStore(t)
	// Cleaned to root-relative, so this stays inside root and is not found.
	if _, err := s.Read("../secret.txt"); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("../ read: got %v", err)
	}
	if err := os.Symlink(filepath.Join(dir, "secret.txt"), filepath.Join(s.Root(), "link.txt")); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Read("link.txt"); !errors.Is(err, ErrOutsideRoot) {
		t.Fatalf("symlink read: got %v", err)
	}
	if _, err := s.Write("link.txt", "x", 0); !errors.Is(err, ErrOutsideRoot) {
		t.Fatalf("symlink write: got %v", err)
	}
	entries, _ := s.List("")
	for _, e := range entries {
		if e.Name == "link.txt" || e.Name == ".git" {
			t.Fatalf("%s should not be listed", e.Name)
		}
	}
}

func TestWriteConflict(t *testing.T) {
	s, _ := newStore(t)
	fc, err := s.Read("configuration.yaml")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.Write("configuration.yaml", "a: 1\n", fc.Version); err != nil {
		t.Fatalf("first save: %v", err)
	}
	if _, err := s.Write("configuration.yaml", "a: 2\n", fc.Version); !errors.Is(err, ErrConflict) {
		t.Fatalf("stale save: got %v", err)
	}
	got, _ := os.ReadFile(filepath.Join(s.Root(), "configuration.yaml"))
	if string(got) != "a: 1\n" {
		t.Fatalf("content = %q", got)
	}
}

func TestCreate(t *testing.T) {
	s, _ := newStore(t)
	if _, err := s.Create("packages", true); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Create("packages/lights.yaml", false); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Create("packages/lights.yaml", false); !errors.Is(err, ErrExists) {
		t.Fatalf("duplicate create: got %v", err)
	}
}
