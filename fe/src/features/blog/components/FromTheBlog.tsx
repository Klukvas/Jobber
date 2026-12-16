import { useTranslation } from "react-i18next";
import { getAllPosts } from "../lib/blogLoader";
import { getFeaturedPosts } from "../lib/relatedPosts";
import { RelatedPosts } from "./RelatedPosts";

export function FromTheBlog({ clusters }: { clusters: readonly string[] }) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language.split("-")[0];
  const posts = getFeaturedPosts(
    clusters,
    getAllPosts(lang),
    getAllPosts("en"),
  );
  return (
    <div lang={lang} className="mx-auto w-full max-w-3xl px-4">
      <RelatedPosts heading={t("blog.fromTheBlog")} posts={posts} />
    </div>
  );
}
