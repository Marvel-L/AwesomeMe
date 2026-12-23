// An isolated loopback demo. Workspace data is never written into the checkout.
package main

import (
	"bytes"
	"crypto/rand"
	"embed"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"html/template"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"
)

//go:embed views.html library.css studio.js
var files embed.FS

type entry struct {
	ID string
	edition
	Label  string
	HasLab bool
}
type topicCard struct {
	topic
	Count int
}
type groupNav struct {
	Name   string
	Topics []topicCard
	Size   int
	Open   bool
}
type block struct{ Kind, Text string }
type page struct {
	Base, View, Group, Topic, Query, Heading, Message, Recent, Kind string
	Author, HasLab                                                  bool
	Groups                                                          []groupNav
	Cards                                                           []topicCard
	Rows                                                            []entry
	Topics                                                          []topic
	Doc                                                             document
	Edition                                                         edition
	Blocks                                                          []block
	Related                                                         []entry
	Pages                                                           []int
	Page, Total, DocCount, TopicCount                               int
}

func listURL(base, view, group, topic, query string, p int) string {
	v := url.Values{}
	for k, s := range map[string]string{"view": view, "group": group, "topic": topic, "q": query} {
		if s != "" && !(k == "view" && s == "articles") {
			v.Set(k, s)
		}
	}
	if p > 1 {
		v.Set("page", strconv.Itoa(p))
	}
	if len(v) == 0 {
		return base + "/"
	}
	return base + "/?" + v.Encode()
}

var views = template.Must(template.New("pages").Funcs(template.FuncMap{
	"list": listURL, "summary": summary, "topicName": func(id string) string { return topicByID(id).Name },
	"num": func(i int) string { return fmt.Sprintf("%02d", i) },
}).ParseFS(files, "views.html"))

func blocks(text string) []block {
	var out []block
	for _, line := range strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		kind := "p"
		for _, p := range [][2]string{{"### ", "h3"}, {"## ", "h2"}, {"# ", "h2"}, {"> ", "quote"}, {"- ", "item"}} {
			if strings.HasPrefix(line, p[0]) {
				kind = p[1]
				line = strings.TrimPrefix(line, p[0])
				break
			}
		}
		out = append(out, block{kind, line})
	}
	return out
}

type app struct {
	db  *store
	lab string
}

func cookie(r *http.Request) string {
	c, e := r.Cookie("am_demo_owner")
	if e != nil {
		return ""
	}
	return c.Value
}
func base(id string) string {
	if id == "" {
		return ""
	}
	return "/w/" + id
}
func newPage(r *http.Request, n notebook) page {
	p := page{Base: base(r.PathValue("space")), Author: n.Owner != "" && n.Owner == fingerprint(cookie(r)), Topics: topics}
	if c, err := r.Cookie("am_demo_recent"); err == nil && safeID.MatchString(c.Value) {
		p.Recent = base(c.Value)
	}
	return p
}
func render(w http.ResponseWriter, name string, p page) {
	var buf bytes.Buffer
	if err := views.ExecuteTemplate(&buf, name, p); err != nil {
		log.Print(err)
		http.Error(w, "页面生成失败", 500)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = buf.WriteTo(w)
}
func fail(w http.ResponseWriter, err error) {
	code := 500
	msg := "服务暂不可用，请重试。"
	switch {
	case errors.Is(err, os.ErrNotExist):
		code = 404
		msg = "找不到这篇已发布文章或工作区。"
	case errors.Is(err, errForbidden):
		code = 403
		msg = err.Error()
	case errors.Is(err, errConflict):
		code = 409
		msg = err.Error()
	case errors.Is(err, errIncomplete):
		code = 400
		msg = err.Error()
	default:
		log.Print(err)
	}
	http.Error(w, msg, code)
}
func published(n notebook) []entry {
	rows := []entry{}
	for _, d := range n.Docs {
		if e := d.Published; e != nil {
			rows = append(rows, entry{d.ID, *e, topicByID(e.Topic).Name, d.ID == "lease-1"})
		}
	}
	slices.SortFunc(rows, func(a, b entry) int {
		if a.Order != b.Order {
			return b.Order - a.Order
		}
		return strings.Compare(a.ID, b.ID)
	})
	return rows
}
func window(p *page, count int) (int, int) {
	const size = 8
	last := max(1, (count+size-1)/size)
	p.Page = min(max(1, p.Page), last)
	p.Total = count
	for i := 1; i <= last; i++ {
		if i == 1 || i == last || (i >= p.Page-1 && i <= p.Page+1) {
			p.Pages = append(p.Pages, i)
		} else if p.Pages[len(p.Pages)-1] != 0 {
			p.Pages = append(p.Pages, 0)
		}
	}
	start := (p.Page - 1) * size
	return start, min(start+size, count)
}
func (a app) index(w http.ResponseWriter, r *http.Request) {
	n, err := a.db.read(r.PathValue("space"))
	if err != nil {
		fail(w, err)
		return
	}
	p := newPage(r, n)
	q := r.URL.Query()
	p.View = "articles"
	if q.Get("view") == "topics" {
		p.View = "topics"
	}
	p.Group, p.Topic, p.Query = q.Get("group"), q.Get("topic"), strings.TrimSpace(q.Get("q"))
	p.Page, _ = strconv.Atoi(q.Get("page"))
	if t := topicByID(p.Topic); t.ID != "" {
		p.Group = t.Group
	}
	all := published(n)
	counts := map[string]int{}
	for _, e := range all {
		counts[e.Topic]++
	}
	p.DocCount = len(all)
	p.TopicCount = len(topics)
	match := func(s string) bool { return strings.Contains(strings.ToLower(s), strings.ToLower(p.Query)) }
	for i, name := range groups {
		g := groupNav{Name: name, Open: p.Group == name || (p.Group == "" && i == 0)}
		for _, t := range topics {
			if t.Group != name {
				continue
			}
			c := topicCard{t, counts[t.ID]}
			g.Topics = append(g.Topics, c)
			g.Size++
			if (p.Group == "" || t.Group == p.Group) && (p.Topic == "" || t.ID == p.Topic) && match(t.Name+" "+name) {
				p.Cards = append(p.Cards, c)
			}
		}
		if len(g.Topics) > 3 {
			tail := g.Topics[3:]
			g.Topics = g.Topics[:3]
			for _, t := range tail {
				if t.ID == p.Topic {
					g.Topics[2] = t
					break
				}
			}
		}
		p.Groups = append(p.Groups, g)
	}
	for _, e := range all {
		t := topicByID(e.Topic)
		if (p.Group == "" || p.Group == t.Group) && (p.Topic == "" || p.Topic == t.ID) && match(e.Title+" "+e.Body+" "+t.Name+" "+t.Group) {
			p.Rows = append(p.Rows, e)
		}
	}
	p.Heading = "全部文章"
	if p.View == "topics" {
		p.Heading = "全部专题"
	}
	if p.Group != "" {
		p.Heading = p.Group
	}
	if p.Topic != "" {
		p.Heading = topicByID(p.Topic).Name
	}
	if p.Query != "" {
		p.Heading = "搜索结果"
	}
	if p.View == "topics" {
		lo, hi := window(&p, len(p.Cards))
		p.Cards = p.Cards[lo:hi]
	} else {
		lo, hi := window(&p, len(p.Rows))
		p.Rows = p.Rows[lo:hi]
	}
	render(w, "index", p)
}
func (a app) detail(w http.ResponseWriter, r *http.Request, kind string) {
	n, err := a.db.read(r.PathValue("space"))
	if err != nil {
		fail(w, err)
		return
	}
	p := newPage(r, n)
	if kind != "article" && !p.Author {
		fail(w, errForbidden)
		return
	}
	d, ok := n.Docs[r.PathValue("id")]
	if !ok || (kind == "article" && d.Published == nil) {
		fail(w, os.ErrNotExist)
		return
	}
	p.Doc = d
	p.Kind = kind
	p.Edition = d.Draft
	p.HasLab = d.ID == "lease-1"
	if kind == "article" {
		p.Edition = *d.Published
		p.Doc = document{ID: d.ID, Published: d.Published}
	}
	if kind == "review" && r.URL.Query().Get("v") != strconv.Itoa(p.Edition.Revision) {
		fail(w, errConflict)
		return
	}
	p.Blocks = blocks(p.Edition.Body)
	p.Heading = p.Edition.Title
	for _, e := range published(n) {
		if e.Topic == p.Edition.Topic && e.ID != d.ID {
			p.Related = append(p.Related, e)
		}
	}
	if r.URL.Query().Get("saved") == "1" {
		p.Message = "草稿已保存到服务器"
	}
	if r.URL.Query().Get("published") == "1" {
		p.Message = "发布成功，读者现在看到的是这一版。"
	}
	if kind == "editor" {
		render(w, "editor", p)
	} else {
		render(w, "article", p)
	}
}
func (a app) start(w http.ResponseWriter, r *http.Request) {
	id, key, err := a.db.create()
	if err != nil {
		fail(w, err)
		return
	}
	http.SetCookie(w, &http.Cookie{Name: "am_demo_owner", Value: key, Path: base(id) + "/", HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: 60 * 60 * 24 * 30})
	http.SetCookie(w, &http.Cookie{Name: "am_demo_recent", Value: id, Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: 60 * 60 * 24 * 30})
	doc := r.FormValue("id")
	if _, ok := sample().Docs[doc]; !ok {
		doc = "lease-1"
	}
	http.Redirect(w, r, base(id)+"/studio/"+doc, http.StatusSeeOther)
}
func (a app) createDoc(w http.ResponseWriter, r *http.Request) {
	id := rand.Text()
	err := a.db.update(r.PathValue("space"), cookie(r), func(n *notebook) error {
		n.Docs[id] = document{ID: id, Draft: edition{Topic: "lease", Revision: 1}}
		return nil
	})
	if err != nil {
		fail(w, err)
		return
	}
	http.Redirect(w, r, base(r.PathValue("space"))+"/studio/"+id, http.StatusSeeOther)
}
func (a app) studioIndex(w http.ResponseWriter, r *http.Request) {
	n, err := a.db.read(r.PathValue("space"))
	if err != nil {
		fail(w, err)
		return
	}
	p := newPage(r, n)
	if !p.Author {
		fail(w, errForbidden)
		return
	}
	p.Heading = "作者工作台"
	p.Query = strings.TrimSpace(r.URL.Query().Get("q"))
	for _, d := range n.Docs {
		if !strings.Contains(strings.ToLower(d.Draft.Title+" "+topicByID(d.Draft.Topic).Name+" "+d.Draft.Body), strings.ToLower(p.Query)) {
			continue
		}
		label := "已发布"
		if d.Published == nil {
			label = "未发布"
		} else if d.Draft.Revision != d.Published.Revision {
			label = "有新草稿"
		}
		p.Rows = append(p.Rows, entry{d.ID, d.Draft, label, d.ID == "lease-1"})
	}
	slices.SortFunc(p.Rows, func(a, b entry) int {
		if a.Label == "已发布" && b.Label != "已发布" {
			return 1
		}
		if b.Label == "已发布" && a.Label != "已发布" {
			return -1
		}
		return strings.Compare(a.ID, b.ID)
	})
	render(w, "studio", p)
}
func (a app) change(w http.ResponseWriter, r *http.Request) {
	id, space := r.PathValue("id"), r.PathValue("space")
	if err := r.ParseForm(); err != nil {
		http.Error(w, "请求过大或格式错误", 400)
		return
	}
	v, err := strconv.Atoi(r.PostForm.Get("rev"))
	if err != nil {
		http.Error(w, "缺少草稿版本", 400)
		return
	}
	action := r.PostForm.Get("action")
	if !slices.Contains([]string{"save", "review", "publish"}, action) {
		http.Error(w, "未知操作", 400)
		return
	}
	revision := 0
	err = a.db.update(space, cookie(r), func(n *notebook) error {
		d, ok := n.Docs[id]
		if !ok {
			return os.ErrNotExist
		}
		e := d.Draft
		if e.Revision != v {
			return errConflict
		}
		if action == "publish" {
			if strings.TrimSpace(e.Title) == "" || strings.TrimSpace(e.Body) == "" || topicByID(e.Topic).ID == "" {
				return errIncomplete
			}
			e.Order = 101
			for _, x := range n.Docs {
				if x.Published != nil && x.Published.Order >= e.Order {
					e.Order = x.Published.Order + 1
				}
			}
			d.Published = &e
		} else {
			title, body, topic := strings.TrimSpace(r.PostForm.Get("title")), r.PostForm.Get("body"), r.PostForm.Get("topic")
			if topic != "" && topicByID(topic).ID == "" {
				return errIncomplete
			}
			if e.Title != title || e.Body != body || e.Topic != topic {
				e.Title = title
				e.Body = body
				e.Topic = topic
				e.Revision++
				d.Draft = e
			}
		}
		n.Docs[id] = d
		revision = e.Revision
		return nil
	})
	if err != nil {
		fail(w, err)
		return
	}
	if r.Header.Get("Accept") == "application/json" {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]int{"revision": revision})
		return
	}
	dest := base(space) + "/studio/" + id + "?saved=1"
	switch action {
	case "review":
		dest = base(space) + "/review/" + id + "?v=" + strconv.Itoa(revision)
	case "publish":
		dest = base(space) + "/a/" + id + "?published=1"
	}
	http.Redirect(w, r, dest, http.StatusSeeOther)
}
func (a app) handler() http.Handler {
	mux := http.NewServeMux()
	for _, prefix := range []string{"", "/w/{space}"} {
		mux.HandleFunc("GET "+prefix+"/{$}", a.index)
		mux.HandleFunc("GET "+prefix+"/a/{id}", func(w http.ResponseWriter, r *http.Request) { a.detail(w, r, "article") })
	}
	mux.HandleFunc("POST /try", a.start)
	mux.HandleFunc("GET /w/{space}/studio/{$}", a.studioIndex)
	mux.HandleFunc("POST /w/{space}/new", a.createDoc)
	mux.HandleFunc("GET /w/{space}/studio/{id}", func(w http.ResponseWriter, r *http.Request) { a.detail(w, r, "editor") })
	mux.HandleFunc("GET /w/{space}/review/{id}", func(w http.ResponseWriter, r *http.Request) { a.detail(w, r, "review") })
	mux.HandleFunc("POST /w/{space}/studio/{id}", a.change)
	for _, asset := range []string{"library.css", "studio.js"} {
		mux.HandleFunc("GET /assets/"+asset, func(w http.ResponseWriter, r *http.Request) {
			if asset == "studio.js" {
				w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
			} else {
				w.Header().Set("Content-Type", "text/css; charset=utf-8")
			}
			b, _ := files.ReadFile(asset)
			_, _ = w.Write(b)
		})
	}
	for path, file := range map[string]string{"/experiment/{$}": "index.html", "/experiment/reader.css": "reader.css", "/experiment/reader.js": "reader.js"} {
		mux.HandleFunc("GET "+path, func(w http.ResponseWriter, r *http.Request) { http.ServeFile(w, r, filepath.Join(a.lab, file)) })
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, err := net.SplitHostPort(r.Host)
		if err != nil || !(host == "127.0.0.1" || host == "localhost") {
			http.Error(w, "仅限本机预览", 403)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "same-origin")
		if r.Method == "POST" {
			if r.Header.Get("Origin") != "http://"+r.Host {
				http.Error(w, "需要同源作者请求", 403)
				return
			}
			r.Body = http.MaxBytesReader(w, r.Body, 512<<10)
		}
		mux.ServeHTTP(w, r)
	})
}
func main() {
	cache, err := os.UserCacheDir()
	if err != nil {
		log.Fatal(err)
	}
	port := flag.Int("port", 4188, "loopback port")
	dir := flag.String("data", filepath.Join(cache, "AwesomeMe", "library-demo"), "private demo data")
	lab := flag.String("lab", "reader", "static reader experiment directory (relative to the working directory)")
	flag.Parse()
	if _, err = os.Stat(filepath.Join(*lab, "index.html")); err != nil {
		log.Fatal(err)
	}
	if err = os.MkdirAll(*dir, 0700); err != nil {
		log.Fatal(err)
	}
	s := &http.Server{Addr: fmt.Sprintf("127.0.0.1:%d", *port), Handler: (app{&store{dir: *dir}, *lab}).handler(), ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second}
	log.Printf("Library demo: http://%s/", s.Addr)
	log.Fatal(s.ListenAndServe())
}
