package main

import (
	"io"
	"log"
	"net/http"
	"os"
	"time"

	"awesomeme.local/server/internal/site"
)

func main() {
	addr := os.Getenv("AWESOMEME_ADDR")
	if addr == "" {
		addr = "127.0.0.1:8080"
	}

	mux := http.NewServeMux()
	site.Register(mux)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		io.WriteString(w, "ok\n")
	})

	server := &http.Server{
		Addr:              addr,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	log.Printf("AwesomeMe listening on %s", addr)
	log.Fatal(server.ListenAndServe())
}
