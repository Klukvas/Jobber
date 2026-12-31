package repository

import (
	"strings"

	"github.com/andreypavlenko/jobber/modules/resumebuilder/model"
	"github.com/jackc/pgx/v5"
)

// Column lists and row scanners shared by the per-resume section queries and the
// batched ListFullResumes queries, so both read the same columns in the same order.
const (
	contactColumns       = "id, resume_builder_id, full_name, email, phone, location, website, linkedin, github, created_at, updated_at"
	summaryColumns       = "id, resume_builder_id, content, created_at, updated_at"
	experienceColumns    = "id, resume_builder_id, company, position, location, start_date, end_date, is_current, description, sort_order, created_at, updated_at"
	educationColumns     = "id, resume_builder_id, institution, degree, field_of_study, start_date, end_date, is_current, gpa, description, sort_order, created_at, updated_at"
	skillColumns         = "id, resume_builder_id, name, level, sort_order, created_at, updated_at"
	languageColumns      = "id, resume_builder_id, name, proficiency, sort_order, created_at, updated_at"
	certificationColumns = "id, resume_builder_id, name, issuer, issue_date, expiry_date, url, sort_order, created_at, updated_at"
	projectColumns       = "id, resume_builder_id, name, url, start_date, end_date, description, sort_order, created_at, updated_at"
	volunteeringColumns  = "id, resume_builder_id, organization, role, start_date, end_date, description, sort_order, created_at, updated_at"
	customSectionColumns = "id, resume_builder_id, title, content, sort_order, created_at, updated_at"
	sectionOrderColumns  = "id, resume_builder_id, section_key, sort_order, is_visible, column_placement"
)

// qualifyColumns prefixes every column of a comma-separated list with alias.
func qualifyColumns(alias, columns string) string {
	parts := strings.Split(columns, ", ")
	for i, part := range parts {
		parts[i] = alias + "." + part
	}
	return strings.Join(parts, ", ")
}

// collectRows scans every row with scan and closes rows.
func collectRows[T any](rows pgx.Rows, scan func(pgx.Row) (T, error)) ([]T, error) {
	defer rows.Close()
	var items []T
	for rows.Next() {
		item, err := scan(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

// scanSectionEntry scans a single-row lookup, mapping no row to ErrSectionEntryNotFound.
func scanSectionEntry[T any](row pgx.Row, scan func(pgx.Row) (T, error)) (T, error) {
	item, err := scan(row)
	if err != nil {
		var zero T
		if err == pgx.ErrNoRows {
			return zero, model.ErrSectionEntryNotFound
		}
		return zero, err
	}
	return item, nil
}

func scanContact(row pgx.Row) (*model.Contact, error) {
	c := &model.Contact{}
	err := row.Scan(&c.ID, &c.ResumeBuilderID, &c.FullName, &c.Email, &c.Phone, &c.Location, &c.Website, &c.LinkedIn, &c.GitHub, &c.CreatedAt, &c.UpdatedAt)
	return c, err
}

func scanSummary(row pgx.Row) (*model.Summary, error) {
	s := &model.Summary{}
	err := row.Scan(&s.ID, &s.ResumeBuilderID, &s.Content, &s.CreatedAt, &s.UpdatedAt)
	return s, err
}

func scanExperience(row pgx.Row) (*model.Experience, error) {
	e := &model.Experience{}
	err := row.Scan(
		&e.ID, &e.ResumeBuilderID, &e.Company, &e.Position, &e.Location,
		&e.StartDate, &e.EndDate, &e.IsCurrent, &e.Description, &e.SortOrder,
		&e.CreatedAt, &e.UpdatedAt,
	)
	return e, err
}

func scanEducation(row pgx.Row) (*model.Education, error) {
	e := &model.Education{}
	err := row.Scan(
		&e.ID, &e.ResumeBuilderID, &e.Institution, &e.Degree, &e.FieldOfStudy,
		&e.StartDate, &e.EndDate, &e.IsCurrent, &e.GPA, &e.Description, &e.SortOrder,
		&e.CreatedAt, &e.UpdatedAt,
	)
	return e, err
}

func scanSkill(row pgx.Row) (*model.Skill, error) {
	s := &model.Skill{}
	err := row.Scan(&s.ID, &s.ResumeBuilderID, &s.Name, &s.Level, &s.SortOrder, &s.CreatedAt, &s.UpdatedAt)
	return s, err
}

func scanLanguage(row pgx.Row) (*model.Language, error) {
	l := &model.Language{}
	err := row.Scan(&l.ID, &l.ResumeBuilderID, &l.Name, &l.Proficiency, &l.SortOrder, &l.CreatedAt, &l.UpdatedAt)
	return l, err
}

func scanCertification(row pgx.Row) (*model.Certification, error) {
	c := &model.Certification{}
	err := row.Scan(&c.ID, &c.ResumeBuilderID, &c.Name, &c.Issuer, &c.IssueDate, &c.ExpiryDate, &c.URL, &c.SortOrder, &c.CreatedAt, &c.UpdatedAt)
	return c, err
}

func scanProject(row pgx.Row) (*model.Project, error) {
	p := &model.Project{}
	err := row.Scan(&p.ID, &p.ResumeBuilderID, &p.Name, &p.URL, &p.StartDate, &p.EndDate, &p.Description, &p.SortOrder, &p.CreatedAt, &p.UpdatedAt)
	return p, err
}

func scanVolunteering(row pgx.Row) (*model.Volunteering, error) {
	v := &model.Volunteering{}
	err := row.Scan(&v.ID, &v.ResumeBuilderID, &v.Organization, &v.Role, &v.StartDate, &v.EndDate, &v.Description, &v.SortOrder, &v.CreatedAt, &v.UpdatedAt)
	return v, err
}

func scanCustomSection(row pgx.Row) (*model.CustomSection, error) {
	cs := &model.CustomSection{}
	err := row.Scan(&cs.ID, &cs.ResumeBuilderID, &cs.Title, &cs.Content, &cs.SortOrder, &cs.CreatedAt, &cs.UpdatedAt)
	return cs, err
}

func scanSectionOrder(row pgx.Row) (*model.SectionOrder, error) {
	o := &model.SectionOrder{}
	err := row.Scan(&o.ID, &o.ResumeBuilderID, &o.SectionKey, &o.SortOrder, &o.IsVisible, &o.Column)
	return o, err
}
