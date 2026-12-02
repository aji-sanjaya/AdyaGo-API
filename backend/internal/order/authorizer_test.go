package order

import (
	"fmt"
	"os"
	"strings"
	"testing"

	"factoryhub-go/config"
	"factoryhub-go/internal/database"
)

func TestGetOrderAuthorizers(t *testing.T) {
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

	cases := []struct {
		orderID        int
		docNo          string
		wantCount      int
		wantStatuses   []string
		wantRoles      []string
		wantExactUsers []string
	}{
		{
			orderID:      1206310,
			docNo:        "800797 (CO, auto-approved)",
			wantCount:    2,
			wantStatuses: []string{"AP", "AP"},
			wantRoles:    []string{"Purchase Sec Head", "Director Administration"},
		},
		{
			orderID:        1206259,
			docNo:          "800790 (CO, manual)",
			wantCount:      2,
			wantStatuses:   []string{"AP", "AP"},
			wantRoles:      []string{"Purchase Sec Head", "Director Administration"},
			wantExactUsers: []string{"Kezia.Putri", "Inge"},
		},
		{
			orderID:        1206263,
			docNo:          "800791 (IP, checked only)",
			wantCount:      2,
			wantStatuses:   []string{"AP", "IP"},
			wantRoles:      []string{"Purchase Sec Head", "Director Administration"},
			wantExactUsers: []string{"Kezia.Putri", "Director Administration"},
		},
		{
			orderID:        1206276,
			docNo:          "800796 (IP, pending both)",
			wantCount:      2,
			wantStatuses:   []string{"IP", "IP"},
			wantRoles:      []string{"Purchase Sec Head", "Director Administration"},
			wantExactUsers: []string{"Purchase Sec Head", "Director Administration"},
		},
	}

	var draftOrderID int
	if err := db.DB.Raw(`
		SELECT o.c_order_id
		FROM adempiere.c_order o
		WHERE o.issotrx = 'N'
		  AND o.docstatus = 'DR'
		  AND NOT EXISTS (
			SELECT 1
			FROM adempiere.ad_wf_process p
			JOIN adempiere.ad_workflow w ON w.ad_workflow_id = p.ad_workflow_id
			WHERE w.name = 'Process_Order'
			  AND p.record_id = o.c_order_id
		  )
		ORDER BY o.c_order_id DESC
		LIMIT 1
	`).Scan(&draftOrderID).Error; err == nil && draftOrderID > 0 {
		cases = append(cases, struct {
			orderID        int
			docNo          string
			wantCount      int
			wantStatuses   []string
			wantRoles      []string
			wantExactUsers []string
		}{
			orderID:        draftOrderID,
			docNo:          fmt.Sprintf("Draft PO %d (DR, no workflow instance)", draftOrderID),
			wantCount:      2,
			wantStatuses:   []string{"IP", "IP"},
			wantRoles:      []string{"Purchase Sec Head", "Director Administration"},
			wantExactUsers: []string{"Purchase Sec Head", "Director Administration"},
		})
	}

	for _, tc := range cases {
		authorizers, err := svc.GetOrderAuthorizers(tc.orderID)
		if err != nil {
			t.Fatalf("GetOrderAuthorizers(%d) failed: %v", tc.orderID, err)
		}

		fmt.Printf("\n=== AUTHORIZERS FOR ORDER %d (%s) (COUNT: %d) ===\n", tc.orderID, tc.docNo, len(authorizers))
		for i, a := range authorizers {
			fmt.Printf("[%d] ID=%d Seq=%.1f Name='%s' User='%s' Role='%s' Applicable='%s' Status='%s' (%s) Decision='%s' Updated=%v\n",
				i, a.ID, a.Sequence, a.Name, a.UserName, a.ResponsibleRole, a.ApplicableUsers, a.DocStatus, a.StatusLabel, a.ApprovalDecision, a.Updated)
		}

		if len(authorizers) != tc.wantCount {
			t.Errorf("order %d: expected %d authorizers, got %d", tc.orderID, tc.wantCount, len(authorizers))
			continue
		}

		for i, a := range authorizers {
			if a.DocStatus != tc.wantStatuses[i] {
				t.Errorf("order %d[%d]: expected status %q, got %q", tc.orderID, i, tc.wantStatuses[i], a.DocStatus)
			}
			if a.ResponsibleRole != tc.wantRoles[i] {
				t.Errorf("order %d[%d]: expected role %q, got %q", tc.orderID, i, tc.wantRoles[i], a.ResponsibleRole)
			}
			if len(tc.wantExactUsers) > i && a.UserName != tc.wantExactUsers[i] {
				t.Errorf("order %d[%d]: expected user_name %q, got %q", tc.orderID, i, tc.wantExactUsers[i], a.UserName)
			}
			if a.UserName == "" || a.UserName == "Not Assigned" {
				t.Errorf("order %d[%d]: unexpected empty/Not Assigned user_name %q", tc.orderID, i, a.UserName)
			}
			if strings.TrimSpace(a.ApplicableUsers) == "" {
				t.Errorf("order %d[%d]: expected non-empty applicable_users", tc.orderID, i)
			}
		}
	}
}
