import React, { useCallback, useEffect, useRef, useState } from 'react';
import Col from 'react-bootstrap/Col';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import Modal from 'react-bootstrap/Modal';
import SpineOWC from './SpineOWC';
import SpineBNC from './SpineBNC';
import SpinePC from './SpinePC';
import SpinePCD from './SpinePCD';
import { apiUrl } from '../apiUrl';
import { getBookSpineThickness, PHYSICAL_SERIES_SIZES } from './bookSpineSizing';

const EDIT_FIELDS = [
  { key: 'Title', label: 'Title' },
  { key: 'FullTitle', label: 'Full Title' },
  { key: 'Author', label: 'Author' },
  { key: 'AlphaAuthor', label: 'Alpha Author' },
  { key: 'AlphaTitle', label: 'Alpha Title' },
  { key: 'SpineTitle', label: 'Spine Title' },
  { key: 'SeriesId', label: 'Series' },
  { key: 'BookWidth', label: 'Book Width' },
  { key: 'BookHeight', label: 'Book Height' },
  { key: 'ISBN', label: 'ISBN' },
  { key: 'EAN', label: 'EAN' },
  { key: 'Website', label: 'Website' },
  { key: 'Image', label: 'Image URL' },
  { key: 'GOODREADS', label: 'GoodReads URL' },
  { key: 'Price', label: 'Price' },
  { key: 'PAGINATION', label: 'Pagination' },
  { key: 'PublicationYear', label: 'Work Publication Year' },
  { key: 'BINDING', label: 'Binding' },
  { key: 'PCversion', label: 'PC Version' },
  { key: 'PublicationDate', label: 'Publication Date' },
  { key: 'OriginalPublicationDate', label: 'Original Publication Date' },
  { key: 'PenguinID', label: 'Penguin ID' },
  { key: 'BICSubjects', label: 'BIC Subjects' },
  { key: 'BICQualifiers', label: 'BIC Qualifiers' },
  { key: 'Subject', label: 'Subject' },
  { key: 'Illustrations', label: 'Illustrations' },
  { key: 'Notes', label: 'Notes', multiline: true, rows: 3 },
  { key: 'Description', label: 'Description', multiline: true, rows: 4 },
  { key: 'Authors', label: 'Authors (comma-separated)' },
  { key: 'Editors', label: 'Editors (comma-separated)' },
  { key: 'Translators', label: 'Translators (comma-separated)' }
];

const normalizeEditableBook = (book) => {
  const normalized = {};
  EDIT_FIELDS.forEach(({ key }) => {
    normalized[key] = (book?.[key] ?? '').toString();
  });
  normalized.Series = (book?.Series ?? '').toString();
  return normalized;
};

const BookItem = ({
  book,
  titleSubtitle = '',
  index,
  pageIndex,
  header = null,
  colStyle = {},
  colClass = '',
  layout = 'title',
  setBooks,
  onDeleteBook,
  seriesOptions = [],
  bookWorkLinks = new Map(),
  onOpenLinkedWork,
  footer = null,
  onBookClick,
  bookAriaLabel,
  readOnly = false,
  compactMetadata = false,
  editMode = true,
  showEditButton = false,
  onOpenSpineCrop,
  disableBookHover = false
}) => {

  const pagination = Number(book?.PAGINATION || 300);
  const series = (book?.SeriesId || book?.Series || '').toString();
  const seriesId = (book?.SeriesId || book?.Series || 'GEN').toString().replace(/\s+/g, '-').replace(/[^A-Za-z0-9-_]/g, '').toLowerCase();
  const bookUid = String(book?._uid || book?.uid || book?.ISBN || book?.EAN || book?.Title || '');
  const linkedWork = bookWorkLinks.get(bookUid)?.[0];
  const handleBookClick = onBookClick || (linkedWork && onOpenLinkedWork
    ? () => onOpenLinkedWork(linkedWork)
    : undefined);
  const linkedWorkAriaLabel = linkedWork ? `Open Work view for ${book.Title || 'this book'}` : undefined;

  const seriesMeta = seriesOptions.find((option) => option.id === (book?.SeriesId || ''));
  const canOpenSpineCrop = seriesMeta?.spineMode === 'pcd-crop'
    || (!seriesOptions.length && series.toUpperCase() === 'PCD');
  const seriesSize = PHYSICAL_SERIES_SIZES[seriesId] || (Number(seriesMeta?.heightWidthRatio) > 0
    ? { width: 5.25, height: 5.25 * Number(seriesMeta.heightWidthRatio) }
    : null);

  const bookRef = useRef(null);
  const [thicknessWidth, setThicknessWidth] = useState(null);
  const [bookLeftOffset, setBookLeftOffset] = useState(0);
  const [isBookAligned, setIsBookAligned] = useState(false);
  const [loadedCoverSource, setLoadedCoverSource] = useState('');
  const [loadedPcdSpineKey, setLoadedPcdSpineKey] = useState('');
  const [horizontalPadding, setHorizontalPadding] = useState(0);
  const [topPadding, setTopPadding] = useState(0);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editStatus, setEditStatus] = useState('');
  const [deleteStatus, setDeleteStatus] = useState('');
  const [isDeletingBook, setIsDeletingBook] = useState(false);
  const [editForm, setEditForm] = useState(() => normalizeEditableBook(book));

  useEffect(() => {
    setEditForm(normalizeEditableBook(book));
  }, [book]);

  const bookDimensionOverride = {
    width: Number(book?.BookWidth),
    height: Number(book?.BookHeight)
  };
  const hasBookDimensionOverride = bookDimensionOverride.width > 0 && bookDimensionOverride.height > 0;
  const bookAspectRatio = hasBookDimensionOverride
    ? `${bookDimensionOverride.width.toFixed(2)} / ${bookDimensionOverride.height.toFixed(2)}`
    : Number(seriesMeta?.heightWidthRatio) > 0
      ? `1 / ${seriesMeta.heightWidthRatio}`
      : undefined;
  const physicalBookSize = hasBookDimensionOverride ? bookDimensionOverride : seriesSize;
  const horizontalPaddingRatio = physicalBookSize
    ? (PHYSICAL_SERIES_SIZES.container.width - physicalBookSize.width) / PHYSICAL_SERIES_SIZES.container.width / 2
    : 0;
  const topPaddingRatio = physicalBookSize
    ? (PHYSICAL_SERIES_SIZES.container.height - physicalBookSize.height) / PHYSICAL_SERIES_SIZES.container.height
    : 0;

  const thicknessMultiplier = Number(seriesMeta?.thicknessMultiplier) > 0
    ? Number(seriesMeta.thicknessMultiplier)
    : 1;
  const thickness = getBookSpineThickness({
    coverWidth: thicknessWidth,
    pagination,
    series,
    seriesId,
    thicknessMultiplier
  });

  const spineText = (book.SpineTitle || book.Title || '').trim();
  const lastName = (book.AlphaAuthor || '').split(',')[0] || '';
  const showAuthorOnSpine = book.Author && book.Author !== 'Unknown' && lastName && !spineText.toLowerCase().includes(lastName.toLowerCase());
  const authorFull = book.Author || book.AlphaAuthor || '';
  const pcdSpineSource = book?.SpineCrop?.src || book?.SpineCrop?.source;
  const hasPcdSpineImage = Boolean(pcdSpineSource);
  const pcdSpineKey = JSON.stringify(book?.SpineCrop || {});
  const coverReady = !book.Image || loadedCoverSource === book.Image;
  const pcdSpineReady = !hasPcdSpineImage || loadedPcdSpineKey === pcdSpineKey;
  const bookReady = isBookAligned && coverReady && pcdSpineReady;
  const markPcdSpineReady = useCallback(() => setLoadedPcdSpineKey(pcdSpineKey), [pcdSpineKey]);

  useEffect(() => {
    if (!book.Image) return;
    const cover = bookRef.current?.querySelector('.book-front img');
    if (cover?.complete) setLoadedCoverSource(book.Image);
  }, [book.Image]);

  useEffect(() => {
    if (!bookRef.current) return;
    const el = bookRef.current;

    const containerAspect = PHYSICAL_SERIES_SIZES.container.height / PHYSICAL_SERIES_SIZES.container.width;

    const measure = () => {
      const containerEl = el.parentElement;
      const outerEl = containerEl?.parentElement;
      if (!outerEl) return;
      const availableWidth = outerEl.getBoundingClientRect().width || outerEl.offsetWidth || 0;
      if (!availableWidth) return;
      const containerHeight = availableWidth * containerAspect;
      const hPad = Math.round(availableWidth * horizontalPaddingRatio);
      const tPad = Math.round(containerHeight * topPaddingRatio);
      setHorizontalPadding(hPad);
      setTopPadding(tPad);
      setThicknessWidth(availableWidth - 2 * hPad);

      const spineElement = el.querySelector('.book-spine');
      const titleElement = outerEl.parentElement?.querySelector('.book-meta-row strong');
      if (spineElement && titleElement) {
        const spineRect = spineElement.getBoundingClientRect();
        const titleRect = titleElement.getBoundingClientRect();
        const currentOffset = Number.parseFloat(el.style.left) || 0;
        el.style.left = `${currentOffset + 1}px`;
        const shiftedSpineLeft = spineElement.getBoundingClientRect().left;
        el.style.left = `${currentOffset}px`;
        const horizontalScale = shiftedSpineLeft - spineRect.left;
        if (Math.abs(horizontalScale) > 0.01) {
          const nextOffset = currentOffset + (titleRect.left - spineRect.left) / horizontalScale;
          if (Math.abs(nextOffset - currentOffset) > 0.25) {
            setIsBookAligned(false);
            setBookLeftOffset(nextOffset);
          } else {
            setIsBookAligned(true);
          }
        } else {
          setIsBookAligned(true);
        }
      } else {
        setIsBookAligned(true);
      }
    };
    measure();
    let ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(measure);
      ro.observe(el);
      const titleElement = el.parentElement?.parentElement?.parentElement?.querySelector('.book-meta-row strong');
      if (titleElement) ro.observe(titleElement);
    } else {
      window.addEventListener('resize', measure);
    }
    return () => {
      if (ro) ro.disconnect(); else window.removeEventListener('resize', measure);
    };
  }, [seriesId, series, horizontalPaddingRatio, topPaddingRatio, thickness, bookLeftOffset]);



  const isAuthorLayout = layout === 'author';
  const isDesktopViewport = typeof window !== 'undefined' && window.innerWidth >= 768;
  const containerPaddingStyle = isDesktopViewport
    ? { paddingRight: `${horizontalPadding * 2}px`, paddingTop: `${topPadding}px` }
    : { paddingLeft: `${horizontalPadding }px`, paddingRight: `${horizontalPadding }px`, paddingTop: `${topPadding}px` };

  const saveEditedBook = async () => {
    try {
      const uid = book?._uid || book?.ISBN || book?.EAN || book?.Title;
      if (!uid) {
        setEditStatus('Book is missing a stable identifier.');
        return;
      }

      const nextBook = {
        ...book,
        ...editForm,
        PAGINATION: editForm.PAGINATION,
      };

      const response = await fetch(apiUrl(`/api/books/${encodeURIComponent(uid)}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextBook)
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || 'Failed to save book');
      }

      const savedBook = await response.json();
      if (typeof setBooks === 'function') {
        setBooks((currentBooks) => currentBooks.map((currentBook) => {
          const currentUid = currentBook?._uid || currentBook?.ISBN || currentBook?.EAN || currentBook?.Title;
          return currentUid === uid ? { ...currentBook, ...savedBook } : currentBook;
        }));
      }

      setEditStatus('Saved to database.');
      setShowEditModal(false);
    } catch (error) {
      setEditStatus(error?.message || 'Failed to save book.');
    }
  };

  const deleteBook = async () => {
    const uid = book?._uid || book?.ISBN || book?.EAN || book?.Title;
    if (!uid || typeof onDeleteBook !== 'function') return;
    if (!window.confirm(`Permanently delete "${book.Title || 'this book'}" from the database? Its Work links will also be removed.`)) return;

    setIsDeletingBook(true);
    setDeleteStatus('');
    try {
      await onDeleteBook(uid);
    } catch (error) {
      setDeleteStatus(error?.message || 'Unable to delete book.');
    } finally {
      setIsDeletingBook(false);
    }
  };

  const setBookSeries = (seriesId) => {
    const selected = seriesOptions.find((option) => option.id === seriesId);
    setEditForm((current) => ({ ...current, Series: selected?.name || '', SeriesId: selected?.id || '' }));
  };

  return (
    <Col xs={12} lg={3} className={`mb-3 ${colClass || ''} ${isAuthorLayout ? 'author-view-col' : ''}`} style={colStyle}>
      <div className="py-2 h-100 book-tile">
        {isAuthorLayout && (
        <div className="book-header-row" style={{ minHeight: 26, marginBottom: 8, fontWeight: 700 }}>
          {header ? header : <span style={{ visibility: 'hidden' }}>placeholder</span>}
        </div>)}
        <div
          className={`book-stage-link${handleBookClick ? ' book-stage-link-interactive' : ''}`}
          onClick={handleBookClick}
          onKeyDown={handleBookClick ? (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              handleBookClick();
            }
          } : undefined}
          role={handleBookClick ? 'button' : undefined}
          tabIndex={handleBookClick ? 0 : undefined}
          aria-label={handleBookClick ? (bookAriaLabel || linkedWorkAriaLabel) : undefined}
        >
          <div className={`book-container${disableBookHover ? ' book-container-no-hover' : ''}`} style={containerPaddingStyle}>
            <div
              ref={bookRef}
              className={`book series-${seriesId}`}
              style={{
                left: `${bookLeftOffset}px`,
                visibility: bookReady ? 'visible' : 'hidden',
                aspectRatio: bookAspectRatio,
                '--book-depth-offset': `-${thickness || 0}px`
              }}
            >
              <div className="book-front" style={{ transform: `translateZ(${(thickness || 0) - 1}px)` }}>
                {book.Image && (
                  <img
                    src={book.Image}
                    alt={book.Title}
                    draggable="false"
                    onLoad={() => setLoadedCoverSource(book.Image)}
                    onError={() => setLoadedCoverSource(book.Image)}
                  />
                )}
              </div>

              {(() => {
                const spineProps = { book, pagination: book?.PAGINATION, thickness, spineText, showAuthorOnSpine, author: authorFull };
                const spineMap = {
                  OWC: SpineOWC,
                  BNC: SpineBNC,
                  PC: SpinePC,
                  PCD: hasPcdSpineImage ? SpinePCD : SpinePC
                };
                const SpineComponent = seriesMeta?.spineMode === 'pcd-crop'
                  ? (hasPcdSpineImage ? SpinePCD : SpinePC)
                  : spineMap[(book.SeriesId || '').toUpperCase()] || SpinePC;
                return SpineComponent ? (
                  <SpineComponent
                    {...spineProps}
                    onImageReady={SpineComponent === SpinePCD ? markPcdSpineReady : undefined}
                  />
                ) : null;
              })()}
            </div>
          </div>
        </div>
        <div className="book-meta book-meta-row mt-5">
          <strong>{book.Title || 'Untitled Book'}</strong>
          {titleSubtitle && <span className="book-title-subtitle">{titleSubtitle}</span>}
          <div>{book?.Author || 'Unknown Author'}</div>

          {!compactMetadata && book.GOODREADS && (
            <a target="_blank" href={book?.GOODREADS} rel="noopener noreferrer">GoodReads</a>
          )}
          {!compactMetadata && book.Website && (
            <a target="_blank" href={book?.Website} rel="noopener noreferrer">Website</a>
          )}
          {editMode && !compactMetadata && book.PAGINATION && (
            <div>{book.PAGINATION}p</div>
          )}
          {editMode && !compactMetadata && book.PCversion && (
            <div>{book.PCversion}</div>
          )}
          {editMode && !compactMetadata && thickness && (
            <div>Thickness: {thickness}px</div>
          )}
          {!compactMetadata && hasBookDimensionOverride && (
              <div>Book Size: {physicalBookSize.width} x {physicalBookSize.height}</div>
          )}
        </div>
        {footer}
        {editMode && !readOnly && (!compactMetadata || showEditButton) && <div className="d-flex gap-2 mt-2">
          {(!compactMetadata || showEditButton) && (
            <Button
              type="button"
              size="sm"
              variant="outline-primary"
              onClick={(event) => {
                event.stopPropagation();
                setEditStatus('');
                setShowEditModal(true);
              }}
            >
              Edit
            </Button>
          )}
          {!compactMetadata && typeof onDeleteBook === 'function' && (
            <Button
              size="sm"
              variant="outline-danger"
              onClick={deleteBook}
              disabled={isDeletingBook}
              aria-label={`Delete ${book.Title || 'book'} from database`}
            >
              {isDeletingBook ? 'Deleting...' : 'Delete'}
            </Button>
          )}
        </div>}
        {deleteStatus && <div className="small text-danger mt-1" role="alert">{deleteStatus}</div>}
      </div>

      {!readOnly && <Modal show={showEditModal} onHide={() => setShowEditModal(false)} size="lg" scrollable>
        <Modal.Header closeButton>
          <Modal.Title>Edit Book</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="small text-muted mb-3">Changes are saved to the database and the current app state updates immediately. Leave Series and Series Id blank for books without a series. Leave Book Width and Book Height blank to use the series defaults.</div>
          <Form>
            <div className="row g-3">
              {EDIT_FIELDS.map(({ key, label }) => (
                <div className="col-12 col-md-6" key={key}>
                  <Form.Group controlId={`edit-${key}`}>
                    <Form.Label>{label}</Form.Label>
                    {key === 'SeriesId' ? (
                      <Form.Select value={editForm.SeriesId || ''} onChange={(event) => setBookSeries(event.target.value)}>
                        <option value="">No series</option>
                        {editForm.SeriesId && !seriesOptions.some((option) => option.id === editForm.SeriesId) && <option value={editForm.SeriesId}>{editForm.Series || editForm.SeriesId}</option>}
                        {seriesOptions.map((seriesOption) => <option key={seriesOption.id} value={seriesOption.id}>{seriesOption.name}</option>)}
                      </Form.Select>
                    ) : (key === 'PAGINATION' || key === 'BookWidth' || key === 'BookHeight') ? (
                      <Form.Control
                        type="number"
                        step="any"
                        value={editForm[key]}
                        onChange={(e) => setEditForm((current) => ({ ...current, [key]: e.target.value }))}
                      />
                    ) : (key === 'Description' || key === 'Notes') ? (
                      <Form.Control
                        as="textarea"
                        rows={key === 'Description' ? 4 : 3}
                        value={editForm[key]}
                        onChange={(e) => setEditForm((current) => ({ ...current, [key]: e.target.value }))}
                      />
                    ) : (
                      <Form.Control
                        type="text"
                        value={editForm[key]}
                        onChange={(e) => setEditForm((current) => ({ ...current, [key]: e.target.value }))}
                      />
                    )}
                  </Form.Group>
                </div>
              ))}
            </div>
          </Form>
          {editStatus && <div className="small mt-3">{editStatus}</div>}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setShowEditModal(false)}>
            Cancel
          </Button>
          {canOpenSpineCrop && typeof onOpenSpineCrop === 'function' && (
            <Button variant="outline-primary" onClick={() => onOpenSpineCrop(book?._uid || book?.ISBN || book?.EAN || book?.Title)}>
              Open Spine Crop Tool
            </Button>
          )}
          <Button variant="primary" onClick={saveEditedBook}>
            Save Changes
          </Button>
        </Modal.Footer>
      </Modal>
      }
    </Col>
  );
};

export default BookItem;
