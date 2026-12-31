//go:build integration

package service

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"sync/atomic"
	"testing"
	"time"

	"github.com/andreypavlenko/jobber/modules/resumebuilder/model"
	"github.com/andreypavlenko/jobber/modules/resumebuilder/ports"
	"github.com/andreypavlenko/jobber/modules/resumebuilder/repository"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// countingTracer counts every query sent to Postgres.
type countingTracer struct{ queries atomic.Int64 }

func (c *countingTracer) TraceQueryStart(ctx context.Context, _ *pgx.Conn, _ pgx.TraceQueryStartData) context.Context {
	c.queries.Add(1)
	return ctx
}

func (c *countingTracer) TraceQueryEnd(context.Context, *pgx.Conn, pgx.TraceQueryEndData) {}

type listFullFixture struct {
	pool    *pgxpool.Pool
	repo    *repository.ResumeBuilderRepository
	builder *ResumeBuilderService
	tracer  *countingTracer
}

func newListFullFixture(t *testing.T, maxConns int32) *listFullFixture {
	t.Helper()
	dsn := os.Getenv("TAILORING_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TAILORING_TEST_DATABASE_URL must point to the isolated synthetic database")
	}
	cfg, err := pgxpool.ParseConfig(dsn)
	require.NoError(t, err)
	require.Equal(t, "jobber_builder_verify", cfg.ConnConfig.Database, "refusing writes outside the isolated verification database")
	require.Contains(t, []string{"127.0.0.1", "localhost"}, cfg.ConnConfig.Host)
	cfg.MaxConns = maxConns
	tracer := &countingTracer{}
	cfg.ConnConfig.Tracer = tracer
	pool, err := pgxpool.NewWithConfig(t.Context(), cfg)
	require.NoError(t, err)
	t.Cleanup(pool.Close)
	repo := repository.NewResumeBuilderRepository(pool)
	return &listFullFixture{
		pool:    pool,
		repo:    repo,
		builder: NewResumeBuilderService(repo, &integrationTailoringLimits{pool: pool, maximum: 100}),
		tracer:  tracer,
	}
}

func (f *listFullFixture) newUser(t *testing.T) string {
	t.Helper()
	user := uuid.NewString()
	_, err := f.pool.Exec(t.Context(), `INSERT INTO users(id,email,name,password_hash) VALUES($1,$2,'List full integration','test-only-unused')`, user, user+"@listfull.example.test")
	require.NoError(t, err)
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_, err := f.pool.Exec(ctx, `DELETE FROM users WHERE id=$1`, user)
		assert.NoError(t, err)
	})
	return user
}

// newResume creates a synthetic resume; with sections it fills every section table.
func (f *listFullFixture) newResume(t *testing.T, user, title string, withSections bool) string {
	t.Helper()
	ctx := t.Context()
	rb, err := f.builder.Create(ctx, user, &model.CreateResumeBuilderRequest{Title: title, TemplateID: DefaultTemplateID})
	require.NoError(t, err)
	if !withSections {
		return rb.ID
	}
	id := rb.ID
	require.NoError(t, f.repo.UpsertContact(ctx, &model.Contact{ResumeBuilderID: id, FullName: "Synthetic " + title, Email: "synthetic@example.test"}))
	require.NoError(t, f.repo.UpsertSummary(ctx, &model.Summary{ResumeBuilderID: id, Content: "Summary of " + title}))
	for i := range 2 {
		require.NoError(t, f.repo.CreateExperience(ctx, &model.Experience{ResumeBuilderID: id, Company: fmt.Sprintf("Company %d", i), Position: "Engineer", SortOrder: 1 - i}))
		require.NoError(t, f.repo.CreateSkill(ctx, &model.Skill{ResumeBuilderID: id, Name: fmt.Sprintf("Skill %d", i), SortOrder: i}))
	}
	require.NoError(t, f.repo.CreateEducation(ctx, &model.Education{ResumeBuilderID: id, Institution: "Example University", Degree: "BSc"}))
	require.NoError(t, f.repo.CreateLanguage(ctx, &model.Language{ResumeBuilderID: id, Name: "English", Proficiency: "fluent"}))
	require.NoError(t, f.repo.CreateCertification(ctx, &model.Certification{ResumeBuilderID: id, Name: "Certification", Issuer: "Example"}))
	require.NoError(t, f.repo.CreateProject(ctx, &model.Project{ResumeBuilderID: id, Name: "Project"}))
	require.NoError(t, f.repo.CreateVolunteering(ctx, &model.Volunteering{ResumeBuilderID: id, Organization: "Community", Role: "Helper"}))
	require.NoError(t, f.repo.CreateCustomSection(ctx, &model.CustomSection{ResumeBuilderID: id, Title: "Custom", Content: "Custom content"}))
	require.NoError(t, f.repo.UpsertSectionOrder(ctx, id, []*model.SectionOrder{{SectionKey: "experience", SortOrder: 2, Column: "main", IsVisible: true}}))
	return id
}

func (f *listFullFixture) countQueries(t *testing.T, user string) (int64, []*model.FullResumeDTO) {
	t.Helper()
	before := f.tracer.queries.Load()
	list, err := f.repo.ListFullResumes(t.Context(), user)
	require.NoError(t, err)
	return f.tracer.queries.Load() - before, list
}

func TestTailoringPostgresListFullResumesFixedQueryCount(t *testing.T) {
	f := newListFullFixture(t, 2)
	user := f.newUser(t)
	f.newResume(t, user, "Resume 0", true)

	one, list := f.countQueries(t, user)
	require.Len(t, list, 1)
	for i := 1; i < 10; i++ {
		f.newResume(t, user, fmt.Sprintf("Resume %d", i), true)
	}
	ten, list := f.countQueries(t, user)
	require.Len(t, list, 10)

	t.Logf("ListFullResumes queries: 1 resume=%d, 10 resumes=%d", one, ten)
	assert.Equal(t, one, ten, "query count must not depend on the number of resumes")
	assert.Equal(t, int64(12), one, "List plus one query per section table")
}

func TestTailoringPostgresListFullResumesMatchesGetFullResume(t *testing.T) {
	f := newListFullFixture(t, 2)
	user, other := f.newUser(t), f.newUser(t)
	ids := []string{
		f.newResume(t, user, "Full A", true),
		f.newResume(t, user, "Empty", false),
		f.newResume(t, user, "Full B", true),
	}
	otherID := f.newResume(t, other, "Other user", true)
	otherFull, err := f.repo.GetFullResume(t.Context(), other, otherID)
	require.NoError(t, err)

	list, err := f.repo.ListFullResumes(t.Context(), user)
	require.NoError(t, err)
	builders, err := f.repo.List(t.Context(), user)
	require.NoError(t, err)
	require.Len(t, list, len(ids))

	otherRows := sectionRowIDs(otherFull)
	for i, full := range list {
		assert.Equal(t, builders[i].ID, full.ID, "same order as List")
		assert.NotEqual(t, otherID, full.ID)
		want, err := f.repo.GetFullResume(t.Context(), user, full.ID)
		require.NoError(t, err)
		assert.Equal(t, want, full)
		wantJSON, err := json.Marshal(want)
		require.NoError(t, err)
		gotJSON, err := json.Marshal(full)
		require.NoError(t, err)
		assert.JSONEq(t, string(wantJSON), string(gotJSON))
		for _, rowID := range sectionRowIDs(full) {
			assert.NotContains(t, otherRows, rowID, "another user's section row leaked")
		}
	}

	var empty map[string]any
	for _, full := range list {
		if full.Title == "Empty" {
			data, err := json.Marshal(full)
			require.NoError(t, err)
			require.NoError(t, json.Unmarshal(data, &empty))
		}
	}
	require.NotNil(t, empty)
	assert.Nil(t, empty["contact"])
	assert.Nil(t, empty["summary"])
	for _, key := range []string{"experiences", "educations", "skills", "languages", "certifications", "projects", "volunteering", "custom_sections"} {
		assert.Equal(t, []any{}, empty[key], key)
	}

	otherList, err := f.repo.ListFullResumes(t.Context(), other)
	require.NoError(t, err)
	require.Len(t, otherList, 1)
	assert.Equal(t, otherFull, otherList[0])
}

func TestTailoringPostgresListFullResumesEmpty(t *testing.T) {
	f := newListFullFixture(t, 2)
	user := f.newUser(t)
	list, err := f.repo.ListFullResumes(t.Context(), user)
	require.NoError(t, err)
	data, err := json.Marshal(list)
	require.NoError(t, err)
	assert.JSONEq(t, `[]`, string(data))
}

func TestTailoringPostgresListFullResumesInTransactionPoolOne(t *testing.T) {
	f := newListFullFixture(t, 1)
	user := f.newUser(t)
	f.newResume(t, user, "Resume", true)
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	err := f.repo.RunInTransaction(ctx, func(tx ports.ResumeBuilderRepository) error {
		list, err := tx.ListFullResumes(ctx, user)
		if err == nil && len(list) != 1 {
			err = fmt.Errorf("want 1 resume, got %d", len(list))
		}
		return err
	})
	require.NoError(t, err, "ListFullResumes must reuse the transaction connection")
}

func sectionRowIDs(full *model.FullResumeDTO) []string {
	var ids []string
	for _, e := range full.Experiences {
		ids = append(ids, e.ID)
	}
	for _, e := range full.Educations {
		ids = append(ids, e.ID)
	}
	for _, s := range full.Skills {
		ids = append(ids, s.ID)
	}
	for _, l := range full.Languages {
		ids = append(ids, l.ID)
	}
	for _, c := range full.Certifications {
		ids = append(ids, c.ID)
	}
	for _, p := range full.Projects {
		ids = append(ids, p.ID)
	}
	for _, v := range full.Volunteering {
		ids = append(ids, v.ID)
	}
	for _, c := range full.CustomSections {
		ids = append(ids, c.ID)
	}
	return ids
}
