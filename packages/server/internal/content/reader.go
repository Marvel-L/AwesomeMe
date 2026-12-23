// Package content defines the document model shared by the reader and author studio.
package content

import (
	"context"
	"errors"
)

// ErrNotPublished covers unknown, draft-only and trashed documents alike.
var ErrNotPublished = errors.New("no public revision")

// PublishedArticle contains only values from the revision the author released.
type PublishedArticle struct {
	ID         string
	Revision   int64
	CategoryID string
	Title      string
	Markdown   string
}

// PublishedReader is the only document lookup a public article handler needs.
type PublishedReader interface {
	FindPublished(ctx context.Context, documentID string) (PublishedArticle, error)
}
