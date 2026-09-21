interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export default function Pagination({ currentPage, totalPages, onPageChange }: PaginationProps) {
  if (totalPages <= 1) return null;

  const pages: (number | string)[] = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - currentPage) <= 2) {
      pages.push(i);
    } else if (pages[pages.length - 1] !== '…') {
      pages.push('…');
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 'var(--space-1)',
        padding: 'var(--space-4)',
      }}
    >
      <button
        className="btn btn-outline btn-sm"
        disabled={currentPage <= 1}
        onClick={() => onPageChange(currentPage - 1)}
      >
        ‹ Anterior
      </button>
      {pages.map((p, i) =>
        typeof p === 'string' ? (
          <span
            key={`ellipsis-${i}`}
            style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}
          >
            …
          </span>
        ) : (
          <button
            key={p}
            className={p === currentPage ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
            onClick={() => onPageChange(p)}
            style={{ minWidth: 32 }}
          >
            {p}
          </button>
        ),
      )}
      <button
        className="btn btn-outline btn-sm"
        disabled={currentPage >= totalPages}
        onClick={() => onPageChange(currentPage + 1)}
      >
        Siguiente ›
      </button>
    </div>
  );
}
