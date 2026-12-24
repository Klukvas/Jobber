import { useTranslation } from "react-i18next";
import { getAllPosts } from "../lib/blogLoader";
import { getFeaturedPosts } from "../lib/relatedPosts";
import {
  PUBLIC_CONTAINER,
  PUBLIC_READING_MEASURE,
} from "@/features/home/lib/publicStyles";
import { RelatedPosts } from "./RelatedPosts";

interface FromTheBlogProps {
  readonly clusters: readonly string[];
  /**
   * Container classes; pass "" when the parent already provides the width.
   * Without it (feature pages) the block starts on the page's own 1180px
   * column and the list keeps a reading measure from that left edge, instead
   * of floating centred.
   */
  readonly className?: string;
}

export function FromTheBlog({ clusters, className }: FromTheBlogProps) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language.split("-")[0];
  const posts = getFeaturedPosts(
    clusters,
    getAllPosts(lang),
    getAllPosts("en"),
  );
  const list = <RelatedPosts heading={t("blog.fromTheBlog")} posts={posts} />;
  if (className !== undefined) {
    return (
      <div lang={lang} className={className}>
        {list}
      </div>
    );
  }
  return (
    <div lang={lang} className={PUBLIC_CONTAINER}>
      <div className={PUBLIC_READING_MEASURE}>{list}</div>
    </div>
  );
}
