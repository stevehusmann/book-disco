import React from 'react';
import Row from 'react-bootstrap/Row';
import BookItem from './BookItem';
import MobileChevronRow from './MobileChevronRow';

const getBookKey = (book, fallbackIndex) => {
  return (
    book?._uid ||
    book?.id ||
    [
      book?.SeriesId || book?.Series || 'GEN',
      book?.ISBN || book?.EAN || '',
      book?.Title || 'Untitled',
      book?.Author || book?.AlphaAuthor || 'Unknown',
      book?.PAGINATION || ''
    ].join('::') ||
    `book-${fallbackIndex}`
  );
};

const AuthorView = ({ books, pageIndex = 0, setBooks, seriesOptions = [], onDeleteBook, onOpenSpineCrop, bookWorkLinks, onOpenLinkedWork, editMode = true }) => {
  const formatAuthor = (name) => {
    if (!name) return 'Unknown';
    const s = name.trim();
    if (s.includes(',')) {
      const parts = s.split(',');
      const last = parts[0].trim();
      const rest = parts.slice(1).join(',').trim();
      return rest ? `${rest} ${last}` : last;
    }
    return s;
  };

  // compute first/last indices of each author within the page's books
  const authorBounds = {};
  books.forEach((b, i) => {
    const key = (b.Author || b.AlphaAuthor || 'Unknown').trim() || 'Unknown';
    if (!authorBounds[key]) authorBounds[key] = { first: i, last: i };
    else authorBounds[key].last = i;
  });

  // No alternating backgrounds; we render uniform background and add
  // panel-edge classes for first/last items of each author.

  return (
    <>
      <Row className="d-none d-md-flex author-view-grid">
        {books.map((book, i) => {
          const key = (book.Author || book.AlphaAuthor || 'Unknown').trim() || 'Unknown';
          const bounds = authorBounds[key] || { first: -1, last: -1 };
          const header = i === bounds.first ? formatAuthor(key) : null;
          return (
            <BookItem key={getBookKey(book, i)} book={book} index={i} pageIndex={pageIndex} header={header} layout="author" setBooks={setBooks} seriesOptions={seriesOptions} bookWorkLinks={bookWorkLinks} onOpenLinkedWork={onOpenLinkedWork} onDeleteBook={onDeleteBook} onOpenSpineCrop={onOpenSpineCrop} editMode={editMode} />
          );
        })}
      </Row>

      <div className="d-md-none">
        <MobileChevronRow rowClassName="title-row" ariaLabel="Author view books">
          {books.map((book, i) => {
            const key = (book.Author || book.AlphaAuthor || 'Unknown').trim() || 'Unknown';
            const bounds = authorBounds[key] || { first: -1, last: -1 };
            const header = i === bounds.first ? formatAuthor(key) : null;
            return (
              <BookItem
                key={getBookKey(book, i)}
                book={book}
                index={i}
                pageIndex={pageIndex}
                header={header}
                layout="author"
                colClass="author-mobile-col"
                setBooks={setBooks}
                seriesOptions={seriesOptions}
                bookWorkLinks={bookWorkLinks}
                onOpenLinkedWork={onOpenLinkedWork}
                onDeleteBook={onDeleteBook}
                onOpenSpineCrop={onOpenSpineCrop}
                editMode={editMode}
              />
            );
          })}
        </MobileChevronRow>
      </div>
    </>
  );
};

export default AuthorView;
