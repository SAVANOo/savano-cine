// Package engine implements optional on-device BitTorrent streaming for Savano Cine.
//
// It runs a small loopback HTTP server that serves torrent files with Range support,
// so the Kotlin layer only needs to start/stop it and delegate `/api/addons/torrent-*`.
// Built for Android with `gomobile bind` (see docs/android-torrent.md).
package engine

import (
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/anacrolix/torrent"
	"github.com/anacrolix/torrent/storage"
)

var (
	mu      sync.Mutex
	client  *torrent.Client
	server  *http.Server
	port    int
	cache   string
	maxSize int64
	torrents = map[string]*torrent.Torrent{}
)

var defaultTrackers = []string{
	"udp://tracker.opentrackr.org:1337/announce",
	"udp://open.tracker.cl:1337/announce",
	"udp://tracker.openbittorrent.com:6969/announce",
	"udp://opentracker.i2p.rocks:6969/announce",
	"udp://tracker.torrent.eu.org:451/announce",
	"udp://open.demonii.com:1337/announce",
	"udp://tracker.dler.org:6969/announce",
	"udp://exodus.desync.com:6969/announce",
}

// Start initializes the torrent client and its loopback HTTP server.
func Start(cacheDir string, listenPort int, maxCacheBytes int64) error {
	mu.Lock()
	defer mu.Unlock()
	if client != nil {
		return nil
	}
	if cacheDir == "" {
		return errors.New("cacheDir vazio")
	}
	if err := os.MkdirAll(cacheDir, 0o700); err != nil {
		return err
	}

	cfg := torrent.NewDefaultClientConfig()
	cfg.DataDir = cacheDir
	cfg.DefaultStorage = storage.NewFileWithCompletion(cacheDir, nil)
	cfg.Seed = false
	cfg.NoUpload = false
	// Mobile-friendly limits: keep concurrency bounded on phones.
	cfg.EstablishedConnsPerTorrent = 60
	cfg.HalfOpenConnsPerTorrent = 25
	cfg.ListenPort = 0

	c, err := torrent.NewClient(cfg)
	if err != nil {
		return err
	}

	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", listenPort))
	if err != nil {
		c.Close()
		return err
	}
	actualPort := ln.Addr().(*net.TCPAddr).Port

	mux := http.NewServeMux()
	mux.HandleFunc("/stream/", handleStream)
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"ok":true}`))
	})
	srv := &http.Server{Handler: mux, ReadHeaderTimeout: 10 * time.Second}

	client = c
	server = srv
	port = actualPort
	cache = cacheDir
	if maxCacheBytes > 0 {
		maxSize = maxCacheBytes
	} else {
		maxSize = 3 * 1024 * 1024 * 1024
	}
	go func() {
		_ = srv.Serve(ln)
	}()
	go pruneLoop()
	return nil
}

// Port returns the actual loopback port (0 when stopped).
func Port() int {
	mu.Lock()
	defer mu.Unlock()
	return port
}

// Stop releases the client and closes the server.
func Stop() {
	mu.Lock()
	defer mu.Unlock()
	if server != nil {
		_ = server.Close()
		server = nil
	}
	if client != nil {
		client.Close()
		client = nil
	}
	torrents = map[string]*torrent.Torrent{}
	port = 0
}

// Add registers a torrent by info hash (hex or base32) or magnet URI.
// Returns a stable key used by Status/URL.
func Add(identifier string) (string, error) {
	mu.Lock()
	defer mu.Unlock()
	if client == nil {
		return "", errors.New("engine não iniciado")
	}
	id := strings.TrimSpace(identifier)
	if id == "" {
		return "", errors.New("identificador vazio")
	}
	key := normalizeKey(id)
	if existing, ok := torrents[key]; ok {
		return key, waitInfoLocked(existing)
	}

	var t *torrent.Torrent
	var err error
	if strings.HasPrefix(id, "magnet:") {
		t, err = client.AddMagnet(id)
	} else {
		t, err = client.AddMagnet(buildMagnet(id))
	}
	if err != nil {
		return "", err
	}
	torrents[key] = t
	return key, waitInfoLocked(t)
}

// Status returns a JSON snapshot: peers, download speed, progress and bytes.
func Status(key string) (string, error) {
	mu.Lock()
	t, ok := torrents[key]
	mu.Unlock()
	if !ok {
		return "", errors.New("torrent desconhecido")
	}
	stats := t.Stats()
	payload := map[string]any{
		"key":             key,
		"infoHash":        t.InfoHash().HexString(),
		"name":            t.Name(),
		"numPeers":        stats.ActivePeers,
		"connectedPeers":  stats.ConnectedSeeders + stats.HalfOpenPeers,
		"downloadSpeed":   stats.BytesReadUsefulData.Int64(),
		"progress":        progressOf(t),
		"downloadedBytes": t.BytesCompleted(),
		"totalBytes":      t.Length(),
		"ready":           t.Info() != nil,
	}
	if t.Info() != nil {
		payload["name"] = t.Info().Name
		payload["files"] = len(t.Files())
	}
	out, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	return string(out), nil
}

// StreamURL returns the loopback URL for a file index (0-based) of a torrent.
func StreamURL(key string, fileIdx int) (string, error) {
	mu.Lock()
	defer mu.Unlock()
	if port == 0 {
		return "", errors.New("engine não iniciado")
	}
	if _, ok := torrents[key]; !ok {
		return "", errors.New("torrent desconhecido")
	}
	if fileIdx < 0 {
		fileIdx = 0
	}
	return fmt.Sprintf("http://127.0.0.1:%d/stream/%s/%d", port, key, fileIdx), nil
}

// FilesJSON lists the video files of a torrent (useful for season packs).
func FilesJSON(key string) (string, error) {
	mu.Lock()
	t, ok := torrents[key]
	mu.Unlock()
	if !ok {
		return "", errors.New("torrent desconhecido")
	}
	if err := waitInfo(t); err != nil {
		return "", err
	}
	type fileInfo struct {
		Index int    `json:"index"`
		Path  string `json:"path"`
		Size  int64  `json:"size"`
	}
	files := []fileInfo{}
	for i, f := range t.Files() {
		path := f.DisplayPath()
		if !isVideo(path) {
			continue
		}
		files = append(files, fileInfo{Index: i, Path: path, Size: f.Length()})
	}
	out, err := json.Marshal(map[string]any{"key": key, "name": t.Name(), "files": files})
	if err != nil {
		return "", err
	}
	return string(out), nil
}

// --- internals ---------------------------------------------------------

func normalizeKey(id string) string {
	lower := strings.ToLower(id)
	if i := strings.Index(lower, "btih:"); i >= 0 {
		rest := lower[i+5:]
		if j := strings.IndexAny(rest, "&"); j >= 0 {
			rest = rest[:j]
		}
		return rest
	}
	if i := strings.Index(lower, "urn:btih:"); i >= 0 {
		return lower[i+9:]
	}
	return lower
}

func buildMagnet(infoHash string) string {
	var b strings.Builder
	b.WriteString("magnet:?xt=urn:btih:")
	b.WriteString(strings.TrimSpace(infoHash))
	for _, tracker := range defaultTrackers {
		b.WriteString("&tr=")
		b.WriteString(urlEncode(tracker))
	}
	return b.String()
}

func urlEncode(value string) string {
	replacer := strings.NewReplacer(":", "%3A", "/", "%2F", "?", "%3F", "&", "%26", "=", "%3D")
	return replacer.Replace(value)
}

func waitInfoLocked(t *torrent.Torrent) error {
	mu.Unlock()
	err := waitInfo(t)
	mu.Lock()
	return err
}

func waitInfo(t *torrent.Torrent) error {
	select {
	case <-t.GotInfo():
		return nil
	case <-time.After(45 * time.Second):
		return errors.New("tempo esgotado aguardando metadados do torrent")
	}
}

func progressOf(t *torrent.Torrent) float64 {
	total := t.Length()
	if total <= 0 {
		return 0
	}
	return float64(t.BytesCompleted()) / float64(total)
}

func handleStream(w http.ResponseWriter, r *http.Request) {
	parts := strings.Split(strings.TrimPrefix(r.URL.Path, "/stream/"), "/")
	if len(parts) < 2 {
		http.Error(w, "caminho inválido", http.StatusBadRequest)
		return
	}
	key := parts[0]
	fileIdx, err := strconv.Atoi(parts[1])
	if err != nil {
		http.Error(w, "índice inválido", http.StatusBadRequest)
		return
	}

	mu.Lock()
	t := torrents[key]
	mu.Unlock()
	if t == nil {
		http.Error(w, "torrent desconhecido", http.StatusNotFound)
		return
	}
	if err := waitInfo(t); err != nil {
		http.Error(w, err.Error(), http.StatusGatewayTimeout)
		return
	}
	files := t.Files()
	if fileIdx < 0 || fileIdx >= len(files) {
		http.Error(w, "arquivo inexistente", http.StatusNotFound)
		return
	}
	file := files[fileIdx]
	file.SetPriority(torrent.PiecePriorityNow)
	reader := file.NewReader()
	defer reader.Close()
	reader.SetReadahead(24 << 20)
	reader.SetResponsive()
	w.Header().Set("Content-Type", mimeFor(file.DisplayPath()))
	http.ServeContent(w, r, file.DisplayPath(), time.Time{}, reader)
}

func mimeFor(name string) string {
	lower := strings.ToLower(name)
	switch {
	case strings.HasSuffix(lower, ".mkv"):
		return "video/x-matroska"
	case strings.HasSuffix(lower, ".webm"):
		return "video/webm"
	case strings.HasSuffix(lower, ".avi"):
		return "video/x-msvideo"
	default:
		return "video/mp4"
	}
}

func isVideo(name string) bool {
	lower := strings.ToLower(name)
	for _, ext := range []string{".mp4", ".mkv", ".webm", ".avi", ".mov", ".m4v", ".ts"} {
		if strings.HasSuffix(lower, ext) {
			return true
		}
	}
	return false
}

func pruneLoop() {
	for {
		time.Sleep(10 * time.Minute)
		pruneCache()
	}
}

// pruneCache keeps the on-device cache under the configured budget (best-effort LRU by mtime).
func pruneCache() {
	if cache == "" || maxSize <= 0 {
		return
	}
	var total int64
	type entry struct {
		path string
		size int64
		at   time.Time
	}
	entries := []entry{}
	_ = filepath.Walk(cache, func(path string, info os.FileInfo, err error) error {
		if err != nil || info == nil || info.IsDir() {
			return nil
		}
		total += info.Size()
		entries = append(entries, entry{path: path, size: info.Size(), at: info.ModTime()})
		return nil
	})
	if total <= maxSize {
		return
	}
	// Oldest first.
	for i := 0; i < len(entries); i++ {
		for j := i + 1; j < len(entries); j++ {
			if entries[j].at.Before(entries[i].at) {
				entries[i], entries[j] = entries[j], entries[i]
			}
		}
	}
	for _, e := range entries {
		if total <= maxSize {
			break
		}
		if err := os.Remove(e.path); err == nil {
			total -= e.size
		}
	}
}
