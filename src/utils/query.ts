/** In a database search, % and _ match any text. The backslash makes them normal characters. */
export const escapeSearch = (search: string) =>
  search.replace(/[\\%_]/g, '\\$&');

/** The page numbers of a list. A page past the end becomes the last page. */
export const toPageMeta = (
  total: number,
  { page, limit }: { page: number; limit: number }
) => {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return { page: Math.min(page, totalPages), limit, total, totalPages };
};

/** The part of a list that is on this page, for `findMany`. */
export const toPageRange = ({
  page,
  limit,
}: {
  page: number;
  limit: number;
}) => ({ skip: (page - 1) * limit, take: limit });
