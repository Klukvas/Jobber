import { useTranslation } from "react-i18next";
import { getAllPosts } from "../lib/blogLoader";
import { getFeaturedPosts } from "../lib/relatedPosts";
import { PUBLIC_READING } from "@/features/home/lib/publicStyles";
import { RelatedPosts } from "./RelatedPosts";

interface FromTheBlogProps {
  readonly clusters: readonly string[];
  /** Container classes; pass "" when the parent already provides the width. */
  readonly className?: string;
}

export function FromTheBlog({
  clusters,
  className = PUBLIC_READING,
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
