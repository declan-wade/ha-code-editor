package main

import (
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"log"
	"net/http"
)

type API struct {
	fs       *FileStore
	settings Settings
}

// Settings are add-on options the frontend needs. Zero values mean "use the
// frontend default".
type Settings struct {
	FontSize int `json:"fontSize,omitempty"`
}

// Register mounts the API. All paths are relative to the config root and
// passed as the "path" query parameter.
//
//	GET  /api/list?path=dir     directory listing
//	GET  /api/file?path=f       read a file
//	PUT  /api/file?path=f       save {content, version}
//	POST /api/create?path=p     create {dir: bool}
//	GET  /api/settings          editor settings from the add-on options
func (a *API) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/list", a.list)
	mux.HandleFunc("GET /api/file", a.read)
	mux.HandleFunc("PUT /api/file", a.write)
	mux.HandleFunc("POST /api/create", a.create)
	mux.HandleFunc("GET /api/settings", a.getSettings)
}

func (a *API) getSettings(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, a.settings)
}

func (a *API) list(w http.ResponseWriter, r *http.Request) {
	entries, err := a.fs.List(r.URL.Query().Get("path"))
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, entries)
}

func (a *API) read(w http.ResponseWriter, r *http.Request) {
	fc, err := a.fs.Read(r.URL.Query().Get("path"))
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, fc)
}

func (a *API) write(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Content string `json:"content"`
		Version int64  `json:"version,string"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, MaxFileSize*2)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid request body"})
		return
	}
	fc, err := a.fs.Write(r.URL.Query().Get("path"), body.Content, body.Version)
	if err != nil {
		writeErr(w, err)
		return
	}
	// Don't echo the content back; the client already has it.
	fc.Content = ""
	writeJSON(w, http.StatusOK, fc)
}

func (a *API) create(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Dir bool `json:"dir"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 1024)).Decode(&body)
	e, err := a.fs.Create(r.URL.Query().Get("path"), body.Dir)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, e)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, err error) {
	status := http.StatusInternalServerError
	switch {
	case errors.Is(err, ErrOutsideRoot):
		status = http.StatusForbidden
	case errors.Is(err, fs.ErrNotExist):
		status = http.StatusNotFound
	case errors.Is(err, ErrConflict), errors.Is(err, ErrExists):
		status = http.StatusConflict
	case errors.Is(err, ErrNotText), errors.Is(err, ErrTooLarge):
		status = http.StatusUnprocessableEntity
	case errors.Is(err, fs.ErrPermission):
		status = http.StatusForbidden
	}
	msg := err.Error()
	switch status {
	case http.StatusInternalServerError:
		log.Printf("error: %v", err)
	case http.StatusNotFound:
		msg = "not found"
	}
	writeJSON(w, status, map[string]string{"error": msg})
}
