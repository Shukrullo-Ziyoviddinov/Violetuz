import React from 'react';
import { useTranslation } from 'react-i18next';
import PagedCategoryRow from '../Movies/PagedCategoryRow';

export { getTopRatedMovies } from '../../utils/topRatedMovies';

const TopRatedContent = () => {
  const { t } = useTranslation();

  return (
    <PagedCategoryRow
      category="topRated"
      sectionType="topRated"
      headerTitle={t('movies.topRated')}
      moreTo="/category/topRated"
    />
  );
};

export default TopRatedContent;
