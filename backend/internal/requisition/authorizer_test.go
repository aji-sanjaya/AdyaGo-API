package requisition

import (
	"fmt"
	"os"
	"testing"

	"factoryhub-go/config"
	"factoryhub-go/internal/database"
)

func TestGetRequisitionAuthorizers(t *testing.T) {
	_ = os.Chdir("../..")
	cfg, err := config.LoadConfig()
	if err != nil {
		t.Skip("skipping db test, config load failed:", err)
	}

	db, err := database.ConnectPostgres(cfg)
	if err != nil {
		t.Skip("skipping db test, db connect failed:", err)
	}

	svc := NewService(db, nil, cfg)
	authorizers, err := svc.GetRequisitionAuthorizers(1000752)
	if err != nil {
		t.Fatalf("GetRequisitionAuthorizers failed: %v", err)
	}

	fmt.Printf("\n=== AUTHORIZERS FOR REQUISITION 1000752 (COUNT: %d) ===\n", len(authorizers))
	for i, a := range authorizers {
		fmt.Printf("[%d] ID=%d Seq=%.1f Name='%s' User='%s' Role='%s' Status='%s' (%s) Updated=%v Desc='%s'\n",
			i, a.ID, a.Sequence, a.Name, a.UserName, a.UserDescription, a.DocStatus, a.StatusLabel, a.Updated, a.Description)
	}

	if len(authorizers) != 2 {
		t.Errorf("expected 2 authorizers for req 1000752, got %d", len(authorizers))
	}
}
