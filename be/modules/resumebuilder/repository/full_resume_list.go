package repository

import (
	"context"
	"fmt"

	"github.com/andreypavlenko/jobber/modules/resumebuilder/model"
	"github.com/jackc/pgx/v5"
)

// ListFullResumes returns every builder resume of userID with all sections, in
// List order. It runs a fixed number of queries (List plus one per section table)
// regardless of how many resumes the user has, and every section query checks
// ownership through resume_builders.user_id.
func (r *ResumeBuilderRepository) ListFullResumes(ctx context.Context, userID string) ([]*model.FullResumeDTO, error) {
	// Inside a transaction, read on its own connection (see GetFullResume).
	if _, inTransaction := r.q.(pgx.Tx); inTransaction || r.tx != nil {
		return r.loadFullResumes(ctx, userID)
	}
	conn, err := r.pool.Acquire(ctx)
	if err != nil {
		return nil, fmt.Errorf("acquire connection: %w", err)
	}
	defer conn.Release()

	connRepo := &ResumeBuilderRepository{pool: r.pool, q: conn}
	return connRepo.loadFullResumes(ctx, userID)
}

func (r *ResumeBuilderRepository) loadFullResumes(ctx context.Context, userID string) ([]*model.FullResumeDTO, error) {
	builders, err := r.List(ctx, userID)
	if err != nil {
		return nil, err
	}
	result := make([]*model.FullResumeDTO, len(builders))
	if len(builders) == 0 {
		return result, nil
	}
	byID := make(map[string]*model.FullResumeDTO, len(builders))
	for i, rb := range builders {
		full := &model.FullResumeDTO{
			ResumeBuilderDTO: rb,
			Experiences:      []*model.ExperienceDTO{},
			Educations:       []*model.EducationDTO{},
			Skills:           []*model.SkillDTO{},
			Languages:        []*model.LanguageDTO{},
			Certifications:   []*model.CertificationDTO{},
			Projects:         []*model.ProjectDTO{},
			Volunteering:     []*model.VolunteeringDTO{},
			CustomSections:   []*model.CustomSectionDTO{},
			SectionOrder:     []*model.SectionOrderDTO{},
		}
		result[i] = full
		byID[rb.ID] = full
	}

	steps := []struct {
		name string
		load func() error
	}{
		{"contacts", func() error {
			return loadOwnedSection(ctx, r.q, userID, "resume_contacts", contactColumns, false, scanContact, byID,
				func(c *model.Contact) string { return c.ResumeBuilderID },
				func(f *model.FullResumeDTO, c *model.Contact) { f.Contact = c.ToDTO() })
		}},
		{"summaries", func() error {
			return loadOwnedSection(ctx, r.q, userID, "resume_summaries", summaryColumns, false, scanSummary, byID,
				func(s *model.Summary) string { return s.ResumeBuilderID },
				func(f *model.FullResumeDTO, s *model.Summary) { f.Summary = &model.SummaryDTO{Content: s.Content} })
		}},
		{"experiences", func() error {
			return loadOwnedSection(ctx, r.q, userID, "resume_experiences", experienceColumns, true, scanExperience, byID,
				func(e *model.Experience) string { return e.ResumeBuilderID },
				func(f *model.FullResumeDTO, e *model.Experience) { f.Experiences = append(f.Experiences, e.ToDTO()) })
		}},
		{"educations", func() error {
			return loadOwnedSection(ctx, r.q, userID, "resume_educations", educationColumns, true, scanEducation, byID,
				func(e *model.Education) string { return e.ResumeBuilderID },
				func(f *model.FullResumeDTO, e *model.Education) { f.Educations = append(f.Educations, e.ToDTO()) })
		}},
		{"skills", func() error {
			return loadOwnedSection(ctx, r.q, userID, "resume_skills", skillColumns, true, scanSkill, byID,
				func(s *model.Skill) string { return s.ResumeBuilderID },
				func(f *model.FullResumeDTO, s *model.Skill) { f.Skills = append(f.Skills, s.ToDTO()) })
		}},
		{"languages", func() error {
			return loadOwnedSection(ctx, r.q, userID, "resume_languages", languageColumns, true, scanLanguage, byID,
				func(l *model.Language) string { return l.ResumeBuilderID },
				func(f *model.FullResumeDTO, l *model.Language) { f.Languages = append(f.Languages, l.ToDTO()) })
		}},
		{"certifications", func() error {
			return loadOwnedSection(ctx, r.q, userID, "resume_certifications", certificationColumns, true, scanCertification, byID,
				func(c *model.Certification) string { return c.ResumeBuilderID },
				func(f *model.FullResumeDTO, c *model.Certification) {
					f.Certifications = append(f.Certifications, c.ToDTO())
				})
		}},
		{"projects", func() error {
			return loadOwnedSection(ctx, r.q, userID, "resume_projects", projectColumns, true, scanProject, byID,
				func(p *model.Project) string { return p.ResumeBuilderID },
				func(f *model.FullResumeDTO, p *model.Project) { f.Projects = append(f.Projects, p.ToDTO()) })
		}},
		{"volunteering", func() error {
			return loadOwnedSection(ctx, r.q, userID, "resume_volunteering", volunteeringColumns, true, scanVolunteering, byID,
				func(v *model.Volunteering) string { return v.ResumeBuilderID },
				func(f *model.FullResumeDTO, v *model.Volunteering) {
					f.Volunteering = append(f.Volunteering, v.ToDTO())
				})
		}},
		{"custom sections", func() error {
			return loadOwnedSection(ctx, r.q, userID, "resume_custom_sections", customSectionColumns, true, scanCustomSection, byID,
				func(cs *model.CustomSection) string { return cs.ResumeBuilderID },
				func(f *model.FullResumeDTO, cs *model.CustomSection) {
					f.CustomSections = append(f.CustomSections, cs.ToDTO())
				})
		}},
		{"section orders", func() error {
			return loadOwnedSection(ctx, r.q, userID, "resume_section_orders", sectionOrderColumns, true, scanSectionOrder, byID,
				func(o *model.SectionOrder) string { return o.ResumeBuilderID },
				func(f *model.FullResumeDTO, o *model.SectionOrder) {
					f.SectionOrder = append(f.SectionOrder, o.ToDTO())
				})
		}},
	}
	for _, step := range steps {
		if err := step.load(); err != nil {
			return nil, fmt.Errorf("load %s: %w", step.name, err)
		}
	}
	return result, nil
}

// loadOwnedSection reads one section table for all resumes owned by userID and
// hands each row to add for its resume. Rows of resumes that are not in byID
// (created after the List query) are skipped.
func loadOwnedSection[T any](
	ctx context.Context,
	q dbQuerier,
	userID, table, columns string,
	sorted bool,
	scan func(pgx.Row) (T, error),
	byID map[string]*model.FullResumeDTO,
	resumeOf func(T) string,
	add func(*model.FullResumeDTO, T),
) error {
	query := `SELECT ` + qualifyColumns("s", columns) + ` FROM ` + table + ` s
		JOIN resume_builders rb ON rb.id = s.resume_builder_id
		WHERE rb.user_id = $1`
	if sorted {
		query += ` ORDER BY s.resume_builder_id, s.sort_order`
	}
	rows, err := q.Query(ctx, query, userID)
	if err != nil {
		return err
	}
	items, err := collectRows(rows, scan)
	if err != nil {
		return err
	}
	for _, item := range items {
		if full, ok := byID[resumeOf(item)]; ok {
			add(full, item)
		}
	}
	return nil
}
