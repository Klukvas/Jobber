import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { cn } from "@/shared/lib/utils";
import { PUBLIC_INLINE_LINK } from "@/features/home/lib/publicStyles";
import {
  BLOG_AUTHOR,
  EDITORIAL_POLICY_PATH,
  isAutopostedPost,
} from "../lib/blogAuthor";
import { postLanguageTag, type BlogPost } from "../lib/blogLoader";

export function BlogByline({ post }: { post: BlogPost }) {
  const { i18n } = useTranslation();
  const t = i18n.getFixedT(postLanguageTag(post));
  return (
    <div className="mt-3 text-sm leading-relaxed text-muted-foreground">
      <p>
        {t("blog.byline", { name: BLOG_AUTHOR.name })}
        {isAutopostedPost(post) && ` · ${t("blog.aiDisclosure")}`}
      </p>
      {/* Its own row: a 44px target inline in the sentence made whichever
          line it wrapped onto taller than the others. */}
      <Link
        className={cn(PUBLIC_INLINE_LINK, "flex min-h-11 w-fit items-center")}
        to={EDITORIAL_POLICY_PATH}
      >
        {t("blog.howWeWrite")} →
      </Link>
    </div>
  );
}
