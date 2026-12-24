import { useTranslation } from 'react-i18next';
import { PUBLIC_H1, PUBLIC_HERO, PUBLIC_LEAD } from '@/features/home/lib/publicStyles';
import { cn } from '@/shared/lib/utils';

export function BlogHeader() {
  const { t } = useTranslation();

  return (
    <header className={PUBLIC_HERO}>
      <h1 className={PUBLIC_H1}>{t('blog.title')}</h1>
      <p className={cn(PUBLIC_LEAD, 'mt-4')}>{t('blog.subtitle')}</p>
    </header>
  );
}
