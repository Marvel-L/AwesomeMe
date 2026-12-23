package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"regexp"
	"sync"
)

var safeID = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)
var errConflict = errors.New("另一个标签页已保存新版本。你的输入仍保留，请对照最新草稿后再保存。")
var errForbidden = errors.New("这份工作区只允许创建它的作者编辑。")
var errIncomplete = errors.New("发布前请填写标题、正文，并选择一个专题。")

type store struct {
	dir string
	mu  sync.Mutex
}

func fingerprint(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func (s *store) read(id string) (notebook, error) {
	if id == "" {
		return sample(), nil
	}
	if !safeID.MatchString(id) {
		return notebook{}, os.ErrNotExist
	}
	data, err := os.ReadFile(filepath.Join(s.dir, id+".json"))
	if err != nil {
		return notebook{}, err
	}
	var n notebook
	err = json.Unmarshal(data, &n)
	return n, err
}

func (s *store) write(id string, n notebook) error {
	f, err := os.CreateTemp(s.dir, ".draft-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	if err = json.NewEncoder(f).Encode(n); err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), filepath.Join(s.dir, id+".json"))
}

func (s *store) create() (id, key string, err error) {
	id, key = rand.Text(), rand.Text()
	n := sample()
	n.Owner = fingerprint(key)
	err = s.write(id, n)
	return
}

func (s *store) update(id, key string, apply func(*notebook) error) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	n, err := s.read(id)
	if err != nil {
		return err
	}
	if id == "" || key == "" || n.Owner != fingerprint(key) {
		return errForbidden
	}
	if err = apply(&n); err != nil {
		return err
	}
	return s.write(id, n)
}
