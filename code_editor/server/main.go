// Command code-editor serves the editor frontend and a small file API
// scoped to the Home Assistant configuration directory.
package main

import (
	"flag"
	"log"
	"net"
	"net/http"
	"strings"
	"time"
)

// Supervisor's ingress proxy always connects from this address.
const ingressProxyIP = "172.30.32.2"

func main() {
	root := flag.String("root", "/homeassistant", "directory exposed to the editor")
	www := flag.String("www", "./www", "directory holding the built frontend")
	listen := flag.String("listen", ":8099", "listen address")
	hidden := flag.String("hidden", ".git,__pycache__", "comma-separated names hidden from the file tree")
	fontSize := flag.Int("font-size", 0, "editor font size in px (0 uses the frontend default)")
	ingressOnly := flag.Bool("ingress-only", false, "reject requests that do not come from the Supervisor ingress proxy")
	flag.Parse()

	fs, err := NewFileStore(*root, splitList(*hidden))
	if err != nil {
		log.Fatalf("root: %v", err)
	}

	mux := http.NewServeMux()
	api := &API{fs: fs, settings: Settings{FontSize: *fontSize}}
	api.Register(mux)
	mux.Handle("/", staticHandler(*www))

	var handler http.Handler = mux
	if *ingressOnly {
		handler = ingressGuard(handler)
	}

	srv := &http.Server{
		Addr:              *listen,
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
	}
	log.Printf("serving %s on %s", fs.Root(), *listen)
	log.Fatal(srv.ListenAndServe())
}

func splitList(s string) []string {
	var out []string
	for _, p := range strings.Split(s, ",") {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

// ingressGuard only lets the Supervisor ingress proxy through. Home Assistant
// handles authentication before a request reaches the proxy.
func ingressGuard(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, err := net.SplitHostPort(r.RemoteAddr)
		if err != nil || host != ingressProxyIP {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// staticHandler serves the frontend. index.html is never cached so updates
// show up immediately; hashed assets are cached long-term.
func staticHandler(dir string) http.Handler {
	files := http.FileServer(http.Dir(dir))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/assets/") {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			w.Header().Set("Cache-Control", "no-cache")
		}
		files.ServeHTTP(w, r)
	})
}
