// The page size of VDataTable, unless a table sets its own
export const itemsPerPage = 10

// A table that fits on its first page needs no pagination below it
export default function fitsOnFirstPage(items?: unknown[] | null) {
  return (items?.length ?? 0) <= itemsPerPage
}
