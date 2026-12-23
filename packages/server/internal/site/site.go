// Package site serves the public site independently of the demo notebooks.
package site

import (
	"embed"
	"html/template"
	"io/fs"
	"net/http"
)

//go:embed index.html assets
var files embed.FS

var view = template.Must(template.ParseFS(files, "index.html"))

func Register(mux *http.ServeMux) {
	assets, err := fs.Sub(files, "assets")
	if err != nil {
		panic(err)
	}
	mux.Handle("GET /assets/", http.StripPrefix("/assets/", http.FileServerFS(assets)))
	for _, path := range []string{"/{$}", "/library/{$}"} {
		mux.HandleFunc("GET "+path, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			_ = view.Execute(w, r.URL.Path == "/")
		})
	}
}
