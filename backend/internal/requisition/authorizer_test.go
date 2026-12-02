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

	cases := []struct {
		requisitionID int
		desc          string
		wantCount     int
		wantNames     []string
		wantUsers     []string
		wantRoles     []string
		wantStatuses  []string
	}{
		{
			requisitionID: 1000752,
			desc:          "900860 (ICT 1000005, IP)",
			wantCount:     2,
			wantNames:     []string{"Checked By", "Approved By"},
			wantUsers:     []string{"wahyu.hidayat", "Director Administration"},
			wantRoles:     []string{"ICT Sec Head", "Director Administration"},
			wantStatuses:  []string{"AP", "IP"},
		},
		{
			requisitionID: 1000741,
			desc:          "900848 (PPIC 1000021, CO)",
			wantCount:     2,
			wantNames:     []string{"Checked By", "Approved By"},
			wantUsers:     []string{"Rangga", "Ardiansyah.Laode"},
			wantRoles:     []string{"PPIC Manager", "Director Production"},
			wantStatuses:  []string{"AP", "AP"},
		},
		{
			requisitionID: 1000746,
			desc:          "900853 (ENG 1000002, IP)",
			wantCount:     2,
			wantNames:     []string{"Checked By", "Approved By"},
			wantUsers:     []string{"ENG Manager", "Director Production"},
			wantRoles:     []string{"ENG Manager", "Director Production"},
			wantStatuses:  []string{"IP", "IP"},
		},
		{
			requisitionID: 1000747,
			desc:          "900854 (PPIC RMP 1000013, IP)",
			wantCount:     2,
			wantNames:     []string{"Checked By", "Approved By"},
			wantUsers:     []string{"PPIC Manager", "Director Production"},
			wantRoles:     []string{"PPIC Manager", "Director Production"},
			wantStatuses:  []string{"IP", "IP"},
		},
		{
			requisitionID: 1000754,
			desc:          "900862 (ENG 1000002, DR Draft)",
			wantCount:     2,
			wantNames:     []string{"Checked By", "Approved By"},
			wantUsers:     []string{"ENG Manager", "Director Production"},
			wantRoles:     []string{"ENG Manager", "Director Production"},
			wantStatuses:  []string{"IP", "IP"},
		},
	}

	for _, tc := range cases {
		authorizers, err := svc.GetRequisitionAuthorizers(tc.requisitionID)
		if err != nil {
			t.Fatalf("GetRequisitionAuthorizers(%d) failed: %v", tc.requisitionID, err)
		}

		fmt.Printf("\n=== AUTHORIZERS FOR REQUISITION %d (%s) (COUNT: %d) ===\n", tc.requisitionID, tc.desc, len(authorizers))
		for i, a := range authorizers {
			fmt.Printf("[%d] ID=%d Seq=%.1f Name='%s' User='%s' Role='%s' Status='%s' (%s) Updated=%v\n",
				i, a.ID, a.Sequence, a.Name, a.UserName, a.ResponsibleRole, a.DocStatus, a.StatusLabel, a.Updated)
		}

		if len(authorizers) != tc.wantCount {
			t.Errorf("req %d: expected %d authorizers, got %d", tc.requisitionID, tc.wantCount, len(authorizers))
			continue
		}

		for i, a := range authorizers {
			if a.Name != tc.wantNames[i] {
				t.Errorf("req %d[%d]: expected name %q, got %q", tc.requisitionID, i, tc.wantNames[i], a.Name)
			}
			if a.UserName != tc.wantUsers[i] {
				t.Errorf("req %d[%d]: expected user_name %q, got %q", tc.requisitionID, i, tc.wantUsers[i], a.UserName)
			}
			if a.ResponsibleRole != tc.wantRoles[i] {
				t.Errorf("req %d[%d]: expected responsible_role %q, got %q", tc.requisitionID, i, tc.wantRoles[i], a.ResponsibleRole)
			}
			if a.DocStatus != tc.wantStatuses[i] {
				t.Errorf("req %d[%d]: expected status %q, got %q", tc.requisitionID, i, tc.wantStatuses[i], a.DocStatus)
			}
		}
	}
}
