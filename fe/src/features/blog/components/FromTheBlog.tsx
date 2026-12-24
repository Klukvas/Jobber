import { useTranslation } from "react-i18next";
import { getAllPosts } from "../lib/blogLoader";
import { getFeaturedPosts } from "../lib/relatedPosts";
import { cn } from "@/shared/lib/utils";
import { PUBLIC_CONTAINER } from "@/features/home/lib/publicStyles";
import { RelatedPosts } from "./RelatedPosts";

/**
 * Feature pages: the block starts on the page's own 1180px column, and the
 * list keeps a reading measure from that left edge instead of floating centred.
 */
const FEATURE_PAGE_COLUMN = cn(PUBLIC_CONTAINER, "[&>nav]:max-w-[760px]");

interface FromTheBlogProps {
  readonly clusters: readonly string[];
  /** Container classes; pass "" when the parent already provides the width. */
  readonly className?: string;
}

export function FromTheBlog({
  clusters,
  className = FEATURE_PAGE_COLUMN,
}: FromTheBlogProps) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language.split("-")[0];
  const posts = getFeaturedPosts(
    clusters,
    getAllPosts(lang),
    getAllPosts("en"),
  );
  return (
    <div lang={lang} className={className}>
      <RelatedPosts heading={t("blog.fromTheBlog")} posts={posts} />
    </div>
  );
}
