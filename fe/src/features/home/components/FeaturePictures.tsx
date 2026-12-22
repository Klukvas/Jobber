import { Trans, useTranslation } from "react-i18next";
import type { SlideId } from "../lib/sliderLogic";

/*
 * Drawn illustrations for the four feature slides. Each one is a figure with a
 * localized description; everything drawn inside it is hidden from assistive
 * technology and nothing in it is interactive.
 */

interface BoardJob {
  readonly role: string;
  readonly employer: string;
  readonly note?: string;
}

interface BoardColumn {
  readonly stage: string;
  readonly dotClass: string;
  readonly jobs: readonly BoardJob[];
}

// Employer names are invented proper names, so they are not translated.
const BOARD_COLUMNS: readonly BoardColumn[] = [
  {
    stage: "saved",
    dotClass: "fs-dot-stone",
    jobs: [
      { role: "cook", employer: "Bluebird Café" },
      { role: "receptionist", employer: "Linden Dental", note: "note" },
    ],
  },
  {
    stage: "applied",
    dotClass: "fs-dot-sky",
    jobs: [
      { role: "teller", employer: "Harbor Finance", note: "appliedDate" },
      { role: "driver", employer: "Parcelly" },
      { role: "sales", employer: "Northside Market" },
    ],
  },
  {
    stage: "interview",
    dotClass: "fs-dot-amber",
    jobs: [
      { role: "nurse", employer: "St. Anne's Clinic", note: "reminder" },
    ],
  },
  {
    stage: "offer",
    dotClass: "fs-dot-lime",
    jobs: [{ role: "teacher", employer: "Oakfield School" }],
  },
];

const MATCH_ROWS = [
  { key: "scheduling", isPresent: true, hideOnSmall: false },
  { key: "stock", isPresent: true, hideOnSmall: true },
  { key: "budget", isPresent: false, hideOnSmall: false },
  { key: "safety", isPresent: false, hideOnSmall: false },
] as const;

function BoardPicture() {
  const { t } = useTranslation();
  const prefix = "home.pictures.board";
  return (
    <figure
      className="fs-frame fs-pic"
      aria-label={t(`${prefix}.label`)}
      data-testid="feature-picture-track"
    >
      <div className="fs-frame-head" aria-hidden="true">
        <div className="fs-frame-title">{t(`${prefix}.title`)}</div>
        <span className="fs-view-toggle">
          <span>{t(`${prefix}.list`)}</span>
          <span className="fs-on">{t(`${prefix}.board`)}</span>
        </span>
      </div>
      <div className="fs-board" aria-hidden="true">
        {BOARD_COLUMNS.map((column) => (
          <div key={column.stage}>
            <h4 className="fs-col-title">
              <span className={`fs-dot ${column.dotClass}`} />
              {t(`${prefix}.${column.stage}`)}{" "}
              <span className="fs-col-count">{column.jobs.length}</span>
            </h4>
            {column.jobs.map((job) => (
              <div className="fs-job" key={job.role}>
                <b>{t(`${prefix}.${job.role}`)}</b>
                <span>{job.employer}</span>
                {job.note && <small>{t(`${prefix}.${job.note}`)}</small>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </figure>
  );
}

function MatchPicture() {
  const { t } = useTranslation();
  const prefix = "home.pictures.match";
  return (
    <figure
      className="fs-frame fs-pic"
      aria-label={t(`${prefix}.label`)}
      data-testid="feature-picture-tailor"
    >
      <div className="fs-frame-head" aria-hidden="true">
        <div>
          <div className="fs-frame-title">{t(`${prefix}.title`)}</div>
          <div className="fs-frame-sub">{t(`${prefix}.job`)}</div>
        </div>
        <span className="fs-chip">{t(`${prefix}.example`)}</span>
      </div>
      <div aria-hidden="true">
        <table className="fs-match-table">
          <thead>
            <tr>
              <th>{t(`${prefix}.requirement`)}</th>
              <th>{t(`${prefix}.resume`)}</th>
            </tr>
          </thead>
          <tbody>
            {MATCH_ROWS.map((row) => (
              <tr key={row.key} className={row.hideOnSmall ? "fs-hide-sm" : ""}>
                <td>{t(`${prefix}.${row.key}`)}</td>
                <td className={row.isPresent ? "fs-has" : "fs-gap"}>
                  {t(`${prefix}.${row.isPresent ? "present" : "missing"}`)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="fs-match-foot">{t(`${prefix}.guidance`)}</p>
        <div className="fs-match-actions fs-hide-sm">
          <span className="fs-fake-btn">{t(`${prefix}.action`)}</span>
        </div>
      </div>
    </figure>
  );
}

function LetterPicture() {
  const { t } = useTranslation();
  const prefix = "home.pictures.letter";
  return (
    <figure
      className="fs-frame fs-pic"
      aria-label={t(`${prefix}.label`)}
      data-testid="feature-picture-write"
    >
      <div className="fs-split" aria-hidden="true">
        <div className="fs-split-job">
          <div className="fs-frame-title">{t(`${prefix}.job`)}</div>
          <div className="fs-frame-sub">Bloom &amp; Co</div>
          <dl className="fs-job-facts">
            <dt>{t(`${prefix}.stage`)}</dt>
            <dd>{t(`${prefix}.applied`)}</dd>
            <dt>{t(`${prefix}.resume`)}</dt>
            <dd>{t(`${prefix}.tailored`)}</dd>
            <dt>{t(`${prefix}.note`)}</dt>
            <dd>{t(`${prefix}.noteText`)}</dd>
          </dl>
        </div>
        <div className="fs-split-letter">
          <div className="fs-frame-title fs-letter-title">
            {t(`${prefix}.title`)}
            <span className="fs-chip">{t(`${prefix}.draft`)}</span>
          </div>
          <div className="fs-letter">
            <p>{t(`${prefix}.greeting`)}</p>
            <p>
              <Trans i18nKey={`${prefix}.body`} components={[<mark />]} />
            </p>
            <p>{t(`${prefix}.closing`)}</p>
          </div>
        </div>
      </div>
    </figure>
  );
}

function InterviewPicture() {
  const { t } = useTranslation();
  const prefix = "home.pictures.interview";
  return (
    <figure
      className="fs-frame fs-pic"
      aria-label={t(`${prefix}.label`)}
      data-testid="feature-picture-prepare"
    >
      <div className="fs-frame-head" aria-hidden="true">
        <div>
          <div className="fs-frame-title">{t(`${prefix}.title`)}</div>
          <div className="fs-frame-sub">{t(`${prefix}.job`)}</div>
        </div>
        <span className="fs-chip">{t(`${prefix}.likely`)}</span>
      </div>
      <div className="fs-question" aria-hidden="true">
        <div className="fs-question-text">{t(`${prefix}.question`)}</div>
        <div className="fs-answer">
          <small>{t(`${prefix}.answerLabel`)}</small>
          {t(`${prefix}.answer`)}
        </div>
        <div className="fs-feedback">
          <small>{t(`${prefix}.feedbackLabel`)}</small>
          {t(`${prefix}.feedback`)}
        </div>
      </div>
    </figure>
  );
}

export function FeaturePicture({ slide }: { readonly slide: SlideId }) {
  switch (slide) {
    case "track":
      return <BoardPicture />;
    case "tailor":
      return <MatchPicture />;
    case "write":
      return <LetterPicture />;
    case "prepare":
      return <InterviewPicture />;
  }
}
