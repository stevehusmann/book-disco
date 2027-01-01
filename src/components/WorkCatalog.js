import { useEffect, useMemo, useState } from 'react';
import Modal from 'react-bootstrap/Modal';
import { apiUrl } from '../apiUrl';
import { groupCatalogAuthors } from '../authorCatalog';
import { getSurname } from './AuthorWorksView';

const formatAuthorName = (author) => {
  let name = String(author.name || '').trim().replace(/\s+/g, ' ');
  if (!name.includes(' ') && !name.includes(',')) {
    const sortName = String(author.sortName || '').trim().replace(/\s+/g, ' ');
    if (sortName.includes(' ') || sortName.includes(',')) name = sortName;
  }
  if (!name.includes(',')) return name;
  const parts = name.split(',').map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return name;
  return `${parts.slice(1).join(' ')} ${parts[0]}`;
};

const getPublicationYear = (date) => {
  const year = Number.parseInt(String(date || ''), 10);
  return Number.isFinite(year) ? year : null;
};

const comparePublicationOrder = (left, right) => {
  const leftYear = getPublicationYear(left.releaseDate);
  const rightYear = getPublicationYear(right.releaseDate);
  if (leftYear == null && rightYear == null) return left.title.localeCompare(right.title);
  if (leftYear == null) return 1;
  if (rightYear == null) return -1;
  return leftYear - rightYear || left.title.localeCompare(right.title);
};

const compareCandidatePublicationOrder = (left, right) => {
  const leftYear = getPublicationYear(left.publicationDates[0]?.value);
  const rightYear = getPublicationYear(right.publicationDates[0]?.value);
  if (leftYear == null && rightYear == null) return left.title.localeCompare(right.title);
  if (leftYear == null) return 1;
  if (rightYear == null) return -1;
  return leftYear - rightYear || left.title.localeCompare(right.title);
};

const normalizeTitle = (title) => String(title || '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const getEditionSearchTitle = (title) => String(title || '')
  .replace(/\s*\((?:[^)]*\b(?:novel|short story|story|novella|play|poem|poetry|essay|collection|drama|opera|libretto|screenplay|film|book|work|disambiguation)\b[^)]*)\)\s*$/i, '')
  .trim();

const isLikelyEditionMatch = (workTitle, editionTitle) => {
  const work = normalizeTitle(getEditionSearchTitle(workTitle));
  const edition = normalizeTitle(getEditionSearchTitle(editionTitle));
  if (!work || !edition) return false;
  if (work === edition) return true;
  return edition.includes(work) && work.length / edition.length >= 0.65;
};

const fetchJson = async (path, options) => {
  const response = await fetch(apiUrl(path), options);
  const payload = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(payload?.error || `Request failed (${response.status}).`);
  return payload;
};

const DEFAULT_WORK_TYPES = ['Novel', 'Nonfiction', 'Short Story'];

const WorkCatalog = ({ onBack }) => {
  const [authors, setAuthors] = useState([]);
  const [works, setWorks] = useState([]);
  const [workTypes, setWorkTypes] = useState(DEFAULT_WORK_TYPES);
  const [newWorkType, setNewWorkType] = useState('');
  const [editingExistingWork, setEditingExistingWork] = useState(null);
  const [editingExistingWorkType, setEditingExistingWorkType] = useState('');
  const [selectedAuthorId, setSelectedAuthorId] = useState('');
  const [authorFilter, setAuthorFilter] = useState('');
  const [wikipediaCandidates, setWikipediaCandidates] = useState([]);
  const [workCandidates, setWorkCandidates] = useState([]);
  const [showUnmatchedWorkCandidates, setShowUnmatchedWorkCandidates] = useState(false);
  const [selectedWork, setSelectedWork] = useState(null);
  const [selectedAuthorIds, setSelectedAuthorIds] = useState([]);
  const [coauthorFilter, setCoauthorFilter] = useState('');
  const [selectedBookUids, setSelectedBookUids] = useState([]);
  const [bookSearch, setBookSearch] = useState('');
  const [bookResults, setBookResults] = useState([]);
  const [linkingWorkId, setLinkingWorkId] = useState('');
  const [linkBookSearch, setLinkBookSearch] = useState('');
  const [linkBookResults, setLinkBookResults] = useState([]);
  const [linkBookUids, setLinkBookUids] = useState([]);
  const [reviewedDate, setReviewedDate] = useState('');
  const [reviewedPrecision, setReviewedPrecision] = useState('');
  const [workType, setWorkType] = useState('');
  const [confirmedOriginalDate, setConfirmedOriginalDate] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const selectedAuthor = authors.find((author) => author.id === selectedAuthorId);
  const selectedAuthorAliasIds = selectedAuthor?.aliasIds;
  const filteredAuthors = useMemo(() => {
    const query = authorFilter.trim().toLowerCase();
    return [...authors]
      .filter((author) => !query || `${author.name} ${author.sortName}`.toLowerCase().includes(query))
      .sort((left, right) => (
        getSurname(left).localeCompare(getSurname(right))
        || formatAuthorName(left).localeCompare(formatAuthorName(right))
      ));
  }, [authors, authorFilter]);
  const workAuthorOptions = useMemo(() => {
    const query = coauthorFilter.trim().toLowerCase();
    if (!query) return authors.filter((author) => selectedAuthorIds.includes(author.id));
    return authors.filter((author) => `${author.name} ${author.sortName}`.toLowerCase().includes(query)).slice(0, 100);
  }, [authors, coauthorFilter, selectedAuthorIds]);
  const selectedAuthorWorks = useMemo(() => works
    .filter((work) => (work.authors || []).some((author) => selectedAuthorAliasIds?.includes(author.id)))
    .sort(comparePublicationOrder), [works, selectedAuthorAliasIds]);
  const matchedWorkCandidateCount = workCandidates.filter((candidate) => candidate.suggestedBookUids?.length).length;
  const visibleWorkCandidates = showUnmatchedWorkCandidates
    ? workCandidates
    : workCandidates.filter((candidate) => candidate.suggestedBookUids?.length);

  const loadCatalog = async () => {
    const [authorRows, workRows] = await Promise.all([
      fetchJson('/api/catalog/authors'),
      fetchJson('/api/catalog/works')
    ]);
    setAuthors(groupCatalogAuthors(authorRows));
    setWorks(workRows);
  };

  useEffect(() => {
    loadCatalog().catch((loadError) => setError(loadError.message || 'Unable to load the work catalog.'));
    fetchJson('/api/catalog/work-types')
      .then((categories) => {
        if (Array.isArray(categories) && categories.every((category) => typeof category === 'string')) {
          setWorkTypes(categories);
        }
      })
      .catch(() => {});
  }, []);

  const searchWikipediaAuthors = async (author = selectedAuthor) => {
    if (!author?.name?.trim()) {
      setError('Select an author with a name before searching Wikipedia.');
      return;
    }
    setLoading(true);
    setError('');
    setStatus('');
    try {
      const results = await fetchJson(`/api/catalog/wikipedia/search?q=${encodeURIComponent(author.name)}`);
      setWikipediaCandidates(results);
      if (!results.length) setStatus(`No Wikipedia author pages were found for ${author.name}.`);
    } catch (searchError) {
      setError(searchError.message || 'Wikipedia search failed.');
    } finally {
      setLoading(false);
    }
  };

  const confirmWikipediaAuthor = async (candidate) => {
    setLoading(true);
    setError('');
    try {
      await fetchJson(`/api/catalog/authors/${encodeURIComponent(selectedAuthorId)}/wikipedia`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wikipediaPageTitle: candidate.pageTitle })
      });
      setAuthors((current) => current.map((author) => (
        author.id === selectedAuthorId
          ? { ...author, wikipediaPageTitle: candidate.pageTitle, wikipediaUrl: candidate.url }
          : author
      )));
      setWikipediaCandidates([]);
      setStatus(`Linked ${selectedAuthor.name} to Wikipedia page “${candidate.pageTitle}”. Finding Works and edition matches...`);
      await loadWikipediaWorks(candidate.pageTitle);
    } catch (linkError) {
      setError(linkError.message || 'Unable to link the Wikipedia author.');
    } finally {
      setLoading(false);
    }
  };

  const removeAuthor = async (author) => {
    const authorIds = author.aliasIds || [author.id];
    const recordCount = authorIds.length;
    const message = recordCount === 1
      ? `Remove ${author.name} from the author catalog? Its Work links will be removed; Works and book editions will remain.`
      : `Remove ${author.name} and its ${recordCount} duplicate-name records from the author catalog? Their Work links will be removed; Works and book editions will remain.`;
    if (!window.confirm(message)) return;

    setLoading(true);
    setError('');
    setStatus('');
    try {
      await fetchJson('/api/catalog/authors', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authorIds })
      });
      if (authorIds.includes(selectedAuthorId)) {
        setSelectedAuthorId('');
        setWikipediaCandidates([]);
        setWorkCandidates([]);
        setSelectedWork(null);
      }
      await loadCatalog();
      setStatus(`Removed ${author.name} from the author catalog.`);
    } catch (removeError) {
      setError(removeError.message || `Unable to remove ${author.name} from the author catalog.`);
    } finally {
      setLoading(false);
    }
  };

  const loadWikipediaWorks = async (pageTitle = selectedAuthor?.wikipediaPageTitle) => {
    if (!pageTitle) return;
    setLoading(true);
    setError('');
    setStatus('');
    try {
      const results = await fetchJson(`/api/catalog/wikipedia/authors/works?pageTitle=${encodeURIComponent(pageTitle)}`);
      const candidates = results.map((candidate) => ({
        ...candidate,
        publicationDates: candidate.date ? [candidate.date] : []
      })).sort(compareCandidatePublicationOrder);
      const matchedCandidates = [];
      const failedSearches = [];
      for (let offset = 0; offset < candidates.length; offset += 5) {
        const batch = candidates.slice(offset, offset + 5);
        const batchResults = await Promise.allSettled(batch.map(async (candidate) => {
          const editionSearchTitle = getEditionSearchTitle(candidate.title) || candidate.title;
          const searchTitles = [...new Set([editionSearchTitle, candidate.title].filter(Boolean))];
          const searchResults = await Promise.all(searchTitles.map((title) => (
            fetchJson(`/api/catalog/books?q=${encodeURIComponent(title)}`)
          )));
          return {
            editionSearchTitle,
            editionMatches: [...new Map(searchResults.flat().map((book) => [book.uid, book])).values()]
          };
        }));
        batchResults.forEach((result, index) => {
          let candidate;
          if (result.status === 'fulfilled') {
            const { editionSearchTitle, editionMatches } = result.value;
            candidate = {
              ...batch[index],
              editionSearchTitle,
              editionMatches,
              suggestedBookUids: editionMatches
                .filter((book) => isLikelyEditionMatch(editionSearchTitle, book.title)
                  || isLikelyEditionMatch(batch[index].title, book.title))
                .map((book) => book.uid)
            };
          } else {
            candidate = {
              ...batch[index],
              editionSearchTitle: getEditionSearchTitle(batch[index].title) || batch[index].title,
              editionMatches: [],
              suggestedBookUids: [],
              editionSearchError: result.reason?.message || 'Edition search failed.'
            };
            failedSearches.push(batch[index].title);
          }
          matchedCandidates[offset + index] = candidate;
        });
      }
      setWorkCandidates(matchedCandidates);
      setShowUnmatchedWorkCandidates(false);
      setSelectedWork(null);
      if (!results.length) setStatus('No clearly labeled works or bibliography sections were found on that author page.');
      else if (failedSearches.length) setError(`Could not search book editions for: ${failedSearches.join(', ')}.`);
      else setStatus(`Found ${results.length} Works and suggested matching editions. Review each title, year, and selected edition before saving.`);
    } catch (loadError) {
      setError(loadError.message || 'Unable to load Wikipedia works.');
    } finally {
      setLoading(false);
    }
  };

  const selectAuthor = (author) => {
    setSelectedAuthorId(author.id);
    setWikipediaCandidates([]);
    setWorkCandidates([]);
    setShowUnmatchedWorkCandidates(false);
    setSelectedWork(null);
    setError('');
    setStatus('');
    if (author.wikipediaPageTitle) loadWikipediaWorks(author.wikipediaPageTitle);
    else searchWikipediaAuthors(author);
  };

  const loadBookMatches = async (search, preselectMatches = false) => {
    const query = search.trim();
    if (!query) {
      setBookResults([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const results = await fetchJson(`/api/catalog/books?q=${encodeURIComponent(query)}`);
      setBookResults(results);
      if (preselectMatches) setSelectedBookUids(results.map((book) => book.uid));
    } catch (searchError) {
      setError(searchError.message || 'Unable to search book editions.');
    } finally {
      setLoading(false);
    }
  };

  const beginWorkReview = (candidate) => {
    const reviewCandidate = {
      ...candidate,
      title: candidate.editionSearchTitle || candidate.title
    };
    setSelectedWork(reviewCandidate);
    setSelectedAuthorIds([selectedAuthorId]);
    setSelectedBookUids(candidate.suggestedBookUids || []);
    setReviewedDate(candidate.date?.value || '');
    setReviewedPrecision(candidate.date?.precision ? String(candidate.date.precision) : '');
    setWorkType('');
    setConfirmedOriginalDate(false);
    setBookSearch(reviewCandidate.title);
    setBookResults(candidate.editionMatches || []);
    setError('');
    setStatus('');
  };

  const searchBooks = async (event) => {
    event.preventDefault();
    await loadBookMatches(bookSearch);
  };

  const loadEditionsToLink = async (search) => {
    const query = search.trim();
    if (!query) {
      setLinkBookResults([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      setLinkBookResults(await fetchJson(`/api/catalog/books?q=${encodeURIComponent(query)}`));
    } catch (searchError) {
      setError(searchError.message || 'Unable to search book editions.');
    } finally {
      setLoading(false);
    }
  };

  const searchEditionsToLink = (event) => {
    event.preventDefault();
    loadEditionsToLink(linkBookSearch);
  };

  const toggleEditionLinker = (work) => {
    if (linkingWorkId === work.id) {
      setLinkingWorkId('');
      setLinkBookSearch('');
      setLinkBookResults([]);
      setLinkBookUids([]);
      return;
    }
    setLinkingWorkId(work.id);
    setLinkBookSearch(work.title);
    setLinkBookResults([]);
    setLinkBookUids([]);
    loadEditionsToLink(work.title);
  };

  const saveEditionLinks = async (work) => {
    if (!linkBookUids.length) return;
    setLoading(true);
    setError('');
    try {
      await fetchJson(`/api/catalog/works/${encodeURIComponent(work.id)}/relationships`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookUids: linkBookUids })
      });
      setLinkingWorkId('');
      setLinkBookSearch('');
      setLinkBookResults([]);
      setLinkBookUids([]);
      await loadCatalog();
    } catch (linkError) {
      setError(linkError.message || 'Unable to link book editions to this Work.');
    } finally {
      setLoading(false);
    }
  };

  const saveReviewedWork = async () => {
    if (!selectedWork || !reviewedDate || !reviewedPrecision || !confirmedOriginalDate || !selectedAuthorIds.length) return;
    setLoading(true);
    setError('');
    setStatus('');
    try {
      await fetchJson('/api/catalog/works', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType: 'wikipedia',
          sourceId: selectedWork.sourceId,
          title: selectedWork.title,
          workType,
          releaseDate: reviewedDate,
          datePrecision: Number(reviewedPrecision),
          sourceUrl: selectedWork.sourceUrl,
          sourceStatement: selectedWork.sourceStatement,
          authorIds: selectedAuthorIds,
          bookUids: selectedBookUids
        })
      });
      setStatus(`Added "${selectedWork.title}" to the reviewed Work catalog.`);
      setSelectedWork(null);
      setWorkCandidates((current) => current.filter((candidate) => candidate.sourceId !== selectedWork.sourceId));
      await loadCatalog();
    } catch (saveError) {
      setError(saveError.message || 'Unable to save the reviewed Work.');
    } finally {
      setLoading(false);
    }
  };

  const deleteWork = async (work) => {
    if (!window.confirm(`Remove "${work.title}" from the Work catalog? Book edition records will be kept.`)) return;
    setLoading(true);
    setError('');
    try {
      await fetchJson(`/api/catalog/works/${encodeURIComponent(work.id)}`, { method: 'DELETE' });
      setWorks((current) => current.filter((entry) => entry.id !== work.id));
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to remove the Work.');
    } finally {
      setLoading(false);
    }
  };

  const beginExistingWorkEdit = (work) => {
    setEditingExistingWork(work);
    setEditingExistingWorkType(work.workType || '');
    setError('');
  };

  const saveExistingWorkEdit = async () => {
    if (!editingExistingWork) return;
    setLoading(true);
    setError('');
    try {
      const workType = editingExistingWorkType || null;
      await fetchJson(`/api/catalog/works/${encodeURIComponent(editingExistingWork.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workType })
      });
      setWorks((current) => current.map((work) => (
        work.id === editingExistingWork.id ? { ...work, workType } : work
      )));
      setEditingExistingWork(null);
    } catch (saveError) {
      setError(saveError.message || 'Unable to update the Work category.');
    } finally {
      setLoading(false);
    }
  };

  const addWorkType = async (event) => {
    event.preventDefault();
    const name = newWorkType.trim().replace(/\s+/g, ' ');
    if (!name) return;
    setLoading(true);
    setError('');
    setStatus('');
    try {
      const result = await fetchJson('/api/catalog/work-types', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name })
      });
      setWorkTypes((current) => current.includes(result.name) ? current : [...current, result.name]);
      setNewWorkType('');
      setStatus(`Added Work category “${result.name}”.`);
    } catch (saveError) {
      setError(saveError.message || 'Unable to add the Work category.');
    } finally {
      setLoading(false);
    }
  };

  const removeWorkType = async (name) => {
    if (!window.confirm(`Remove “${name}” from Work categories? Works in this category will become Uncategorized.`)) return;
    setLoading(true);
    setError('');
    setStatus('');
    try {
      const result = await fetchJson(`/api/catalog/work-types/${encodeURIComponent(name)}`, { method: 'DELETE' });
      setWorkTypes((current) => current.filter((category) => category !== name));
      setWorks((current) => current.map((work) => (
        work.workType === name ? { ...work, workType: null } : work
      )));
      setStatus(`Removed “${name}”. ${result.uncategorizedCount || 0} Work(s) are now Uncategorized.`);
    } catch (removeError) {
      setError(removeError.message || 'Unable to remove the Work category.');
    } finally {
      setLoading(false);
    }
  };

  const deleteBook = async (book) => {
    if (!book.uid) {
      setError('Cannot delete this edition because it is missing a stable identifier.');
      return;
    }
    if (!window.confirm(`Permanently delete "${book.title || 'this edition'}" from the database? Its Work links will be removed; the Works will remain.`)) return;

    setLoading(true);
    setError('');
    setStatus('');
    try {
      await fetchJson(`/api/books/${encodeURIComponent(book.uid)}`, { method: 'DELETE' });
      await loadCatalog();
      setStatus(`Deleted "${book.title || 'Edition'}" from the database. Its Works remain.`);
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to delete the book edition.');
    } finally {
      setLoading(false);
    }
  };

  const toggleValue = (values, setValues, value) => {
    setValues((current) => current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value]);
  };

  return (
    <section aria-label="Author work catalog" className="work-catalog">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h4 className="mb-0">Author → Work → Book Catalog</h4>
        <button className="btn btn-secondary" type="button" onClick={onBack}>Back To Library</button>
      </div>
      <p className="small text-muted">
        Wikipedia’s author bibliography pages vary in coverage and formatting. The catalog searches for likely author pages, Works, and matching editions automatically. Confirm the author identity, Work title, publication year, and suggested editions before saving.
      </p>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {status && <div className="alert alert-info" role="status">{status}</div>}

      <div className="row g-3">
        <div className="col-12 col-xl-5">
          <div className="border rounded bg-white p-3 mb-3">
            <h5>1. Normalized authors found in database ({authors.length})</h5>
            <label className="form-label" htmlFor="author-filter">Find an author</label>
            <input
              id="author-filter"
              className="form-control mb-2"
              value={authorFilter}
              onChange={(event) => setAuthorFilter(event.target.value)}
              placeholder="Search authors"
            />
            <div className="list-group mb-3" aria-label="Normalized author list" style={{ maxHeight: '32rem', overflowY: 'auto' }}>
              {!filteredAuthors.length && (
                <div className="list-group-item text-muted">No authors match this search.</div>
              )}
              {filteredAuthors.map((author) => (
                <div
                  className={`list-group-item d-flex align-items-center justify-content-between gap-2${selectedAuthorId === author.id ? ' active' : ''}`}
                  key={author.id}
                >
                  <div className="min-w-0">
                    <div className="text-break">{formatAuthorName(author)}</div>
                    <div className={`small${selectedAuthorId === author.id ? '' : ' text-muted'}`}>
                      {author.wikipediaPageTitle ? `Linked to ${author.wikipediaPageTitle}` : 'Not linked'}
                    </div>
                  </div>
                  <button
                    className={`btn btn-sm flex-shrink-0${selectedAuthorId === author.id ? ' btn-light' : ' btn-outline-primary'}`}
                    type="button"
                    aria-label={`${author.wikipediaPageTitle ? 'Manage' : 'Link'} ${author.name}`}
                    onClick={() => selectAuthor(author)}
                    disabled={loading}
                  >
                    {author.wikipediaPageTitle ? 'Manage' : 'Link'}
                  </button>
                  <button
                    className={`btn btn-sm btn-outline-danger flex-shrink-0${selectedAuthorId === author.id ? ' border-light text-white' : ''}`}
                    type="button"
                    aria-label={`Remove ${author.name} from list`}
                    onClick={() => removeAuthor(author)}
                    disabled={loading}
                  >
                    Remove from list
                  </button>
                </div>
              ))}
            </div>
            {selectedAuthor && (
              <>
                <div className="small mb-2">
                  {selectedAuthor.wikipediaPageTitle
                    ? <>Linked to <a href={selectedAuthor.wikipediaUrl} target="_blank" rel="noreferrer">{selectedAuthor.wikipediaPageTitle}</a>.</>
                    : 'Not linked to a Wikipedia author page yet.'}
                </div>
                <button className="btn btn-outline-primary btn-sm" type="button" onClick={() => searchWikipediaAuthors()} disabled={loading}>
                  Search Wikipedia again
                </button>
                {selectedAuthor.wikipediaPageTitle && (
                  <button className="btn btn-primary btn-sm ms-2" type="button" onClick={loadWikipediaWorks} disabled={loading}>
                    {loading ? 'Loading...' : 'Load works from Wikipedia'}
                  </button>
                )}
              </>
            )}
            {selectedAuthor && (
              <div className="mt-3 border-top pt-3" aria-label="Author view">
                <h6>Author view: Works in publication order</h6>
                {selectedAuthorWorks.length ? (
                  <ol className="mb-0 ps-3">
                    {selectedAuthorWorks.map((work) => (
                      <li key={work.id} className="mb-2">
                        <strong>{work.title}</strong>
                        <span className="text-muted"> · {work.releaseDate}</span>
                        {work.books.length > 0 && (
                          <div className="small text-muted">
                            Editions: {work.books.map((book) => `${book.title}${book.isbn ? ` (${book.isbn})` : ''}`).join('; ')}
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="small text-muted mb-0">No reviewed Works linked to this author yet.</p>
                )}
              </div>
            )}
            {wikipediaCandidates.length > 0 && (
              <div className="list-group mt-3" aria-label="Wikipedia author candidates">
                {wikipediaCandidates.map((candidate) => (
                  <div className="list-group-item" key={candidate.pageTitle}>
                    <div className="d-flex justify-content-between gap-2">
                      <div>
                        <strong>{candidate.pageTitle}</strong>
                        <div className="small text-muted">{candidate.description || 'Wikipedia article'} · <a href={candidate.url} target="_blank" rel="noreferrer">Open page</a></div>
                      </div>
                      <button
                        className="btn btn-sm btn-outline-success align-self-start"
                        type="button"
                        onClick={() => confirmWikipediaAuthor(candidate)}
                        disabled={loading}
                      >
                        Confirm identity
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {workCandidates.length > 0 && (
            <div className="border rounded bg-white p-3">
              <h5>2. Review Works found on Wikipedia ({visibleWorkCandidates.length} shown)</h5>
              <p className="small text-muted">Book-title matches are searched automatically. Likely edition matches are preselected; confirm the suggested matches and publication year before saving.</p>
              <div className="form-check mb-2">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="show-unmatched-work-candidates"
                  checked={showUnmatchedWorkCandidates}
                  onChange={(event) => setShowUnmatchedWorkCandidates(event.target.checked)}
                />
                <label className="form-check-label" htmlFor="show-unmatched-work-candidates">
                  Show works without a likely edition match ({workCandidates.length - matchedWorkCandidateCount})
                </label>
              </div>
              <div className="list-group">
                {visibleWorkCandidates.map((candidate) => (
                  <div className="list-group-item d-flex align-items-start justify-content-between gap-2" key={candidate.sourceId}>
                    <div>
                      <strong>{candidate.editionSearchTitle || candidate.title}</strong>
                      {candidate.editionSearchTitle && candidate.editionSearchTitle !== candidate.title && (
                        <div className="small text-muted">
                          Wikipedia lists this as “{candidate.title}”; matching editions by the shorter title.
                        </div>
                      )}
                      <div className="small text-muted">
                        {candidate.publicationDates.length
                          ? `Publication year found: ${candidate.publicationDates[0].value}`
                          : 'No publication year found'}
                      </div>
                      <div className="small text-muted">
                        {candidate.editionSearchError
                          ? `Edition search failed: ${candidate.editionSearchError}`
                          : `${candidate.suggestedBookUids?.length || 0} likely edition match(es) suggested`}
                      </div>
                      {candidate.suggestedBookUids?.length > 0 && (
                        <ul className="small mt-1 mb-0 ps-3" aria-label={`Likely editions for ${candidate.editionSearchTitle || candidate.title}`}>
                          {candidate.editionMatches
                            .filter((book) => candidate.suggestedBookUids.includes(book.uid))
                            .slice(0, 3)
                            .map((book) => (
                              <li key={book.uid}>{book.title}{book.isbn ? ` · ISBN ${book.isbn}` : ''}</li>
                            ))}
                        </ul>
                      )}
                    </div>
                    <button className="btn btn-sm btn-outline-primary" type="button" onClick={() => beginWorkReview(candidate)}>
                      Review
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="col-12 col-xl-7">
          {selectedWork && (
            <div className="border rounded bg-white p-3 mb-3">
              <h5>3. Confirm Work details</h5>
              <p className="small mb-1">
                <a href={selectedWork.sourceUrl} target="_blank" rel="noreferrer">Source on Wikipedia</a> · Verify this entry describes a distinct literary Work.
              </p>
              <label className="form-label" htmlFor="review-work-title">Work title</label>
              <input
                id="review-work-title"
                className="form-control mb-3"
                value={selectedWork.title}
                onChange={(event) => setSelectedWork((current) => ({ ...current, title: event.target.value }))}
              />
              <label className="form-label" htmlFor="review-work-type">Work type</label>
              <select
                id="review-work-type"
                className="form-select mb-3"
                value={workType}
                onChange={(event) => setWorkType(event.target.value)}
              >
                <option value="">Uncategorized</option>
                {workTypes.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
              <fieldset className="mb-3">
                <legend className="form-label">Publication year</legend>
                {selectedWork.publicationDates.length ? selectedWork.publicationDates.map((date) => (
                  <div className="form-check" key={`${date.value}-${date.precision}`}>
                    <input
                      className="form-check-input"
                      type="radio"
                      name="review-release-date"
                      id={`release-${encodeURIComponent(selectedWork.sourceId)}-${date.precision}-${date.value}`}
                      checked={reviewedDate === date.value && Number(reviewedPrecision) === date.precision}
                      onChange={() => {
                        setReviewedDate(date.value);
                        setReviewedPrecision(String(date.precision));
                        setConfirmedOriginalDate(false);
                      }}
                    />
                    <label className="form-check-label" htmlFor={`release-${encodeURIComponent(selectedWork.sourceId)}-${date.precision}-${date.value}`}>
                      {date.value}
                    </label>
                  </div>
                )) : (
                  <div className="small text-muted">No year was found in this bibliography entry. Enter a year only if you can verify it.</div>
                )}
                <div className="row g-2 mt-1">
                  <div className="col-12">
                    <label className="form-label small" htmlFor="reviewed-date-value">Reviewed publication year</label>
                    <input
                      id="reviewed-date-value"
                      className="form-control form-control-sm"
                      type="number"
                      min="-999999"
                      max="9999"
                      step="1"
                      value={reviewedDate}
                      onChange={(event) => {
                        setReviewedDate(event.target.value);
                        setReviewedPrecision(event.target.value ? '9' : '');
                        setConfirmedOriginalDate(false);
                      }}
                      placeholder="1851"
                    />
                  </div>
                </div>
              </fieldset>
              <div className="form-check mb-3">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="confirm-original-release-date"
                  checked={confirmedOriginalDate}
                  onChange={(event) => setConfirmedOriginalDate(event.target.checked)}
                  disabled={!reviewedDate}
                />
                <label className="form-check-label" htmlFor="confirm-original-release-date">
                  I verified this publication year for the Work, not just for an edition.
                </label>
              </div>

              <fieldset className="mb-3">
                <legend className="form-label">Authors</legend>
                <label className="form-label small" htmlFor="coauthor-filter">Find co-authors to include</label>
                <input
                  id="coauthor-filter"
                  className="form-control form-control-sm mb-2"
                  value={coauthorFilter}
                  onChange={(event) => setCoauthorFilter(event.target.value)}
                  placeholder="Search author names"
                />
                <div className="row row-cols-1 row-cols-md-2 g-1">
                  {workAuthorOptions.map((author) => (
                    <div className="col" key={author.id}>
                      <div className="form-check">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id={`work-author-${author.id}`}
                          checked={selectedAuthorIds.includes(author.id)}
                          onChange={() => toggleValue(selectedAuthorIds, setSelectedAuthorIds, author.id)}
                        />
                        <label className="form-check-label" htmlFor={`work-author-${author.id}`}>{author.name}</label>
                      </div>
                    </div>
                  ))}
                </div>
              </fieldset>

              <fieldset className="mb-3">
                <legend className="form-label">Link existing book editions (optional; one edition can link to multiple Works)</legend>
                <form className="input-group mb-2" onSubmit={searchBooks}>
                  <input
                    className="form-control"
                    aria-label="Search book editions"
                    placeholder="Search by title, author, ISBN, or EAN"
                    value={bookSearch}
                    onChange={(event) => setBookSearch(event.target.value)}
                  />
                  <button className="btn btn-outline-secondary" type="submit" disabled={loading}>Search</button>
                </form>
                {bookResults.map((book) => (
                  <div className="form-check" key={book.uid}>
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id={`work-book-${book.uid}`}
                      checked={selectedBookUids.includes(book.uid)}
                      onChange={() => toggleValue(selectedBookUids, setSelectedBookUids, book.uid)}
                    />
                    <label className="form-check-label" htmlFor={`work-book-${book.uid}`}>
                      {book.title} · {book.author || 'Unknown author'} · ISBN {book.isbn || '—'} · {book.uid}
                    </label>
                  </div>
                ))}
              </fieldset>
              <button
                className="btn btn-success"
                type="button"
                onClick={saveReviewedWork}
                disabled={loading || !selectedWork.title.trim() || !reviewedDate || !confirmedOriginalDate || !selectedAuthorIds.length}
              >
                {loading ? 'Saving...' : 'Confirm and add Work'}
              </button>
              <button className="btn btn-outline-secondary ms-2" type="button" onClick={() => setSelectedWork(null)}>
                Cancel
              </button>
            </div>
          )}

          <div className="border rounded bg-white p-3">
            <h5>Work categories</h5>
            <form className="input-group mb-3" onSubmit={addWorkType}>
              <input
                className="form-control"
                aria-label="New Work category"
                value={newWorkType}
                maxLength={40}
                onChange={(event) => setNewWorkType(event.target.value)}
                placeholder="Add a category"
              />
              <button className="btn btn-outline-primary" type="submit" disabled={loading || !newWorkType.trim()}>
                Add
              </button>
            </form>
            <ul className="list-group mb-3" aria-label="Work categories">
              {workTypes.map((type) => (
                <li className="list-group-item d-flex justify-content-between align-items-center gap-2" key={type}>
                  <span>{type}</span>
                  <button
                    className="btn btn-sm btn-outline-danger"
                    type="button"
                    aria-label={`Remove ${type} category`}
                    onClick={() => removeWorkType(type)}
                    disabled={loading}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <details className="border rounded bg-white p-3 reviewed-works-accordion">
            <summary className="reviewed-works-accordion-toggle">
              <h5 className="mb-0">Reviewed Works ({works.length})</h5>
            </summary>
            {works.length ? (
              <div className="list-group">
                {works.map((work) => (
                  <div className="list-group-item" key={work.id}>
                    <div className="d-flex justify-content-between gap-3">
                      <div className="min-w-0">
                        <strong>{work.title}</strong>
                        <div className="small text-muted">
                          {[work.workType || 'Uncategorized', work.releaseDate, work.authors.map((author) => author.name).join(', ')].filter(Boolean).join(' · ')}
                        </div>
                        {work.books.length && work.authors.some((author) => selectedAuthorAliasIds?.includes(author.id)) ? (
                          <div className="small mt-1">
                            <div className="text-muted">Linked editions</div>
                            {work.books.map((book) => (
                              <div className="d-flex align-items-center justify-content-between gap-2" key={book.uid || `${book.title}-${book.isbn}`}>
                                <span className="text-muted">{book.title} ({book.isbn || book.uid})</span>
                                {book.uid && (
                                  <button
                                    className="btn btn-sm btn-outline-danger flex-shrink-0"
                                    type="button"
                                    aria-label={`Delete ${book.title || 'edition'} from database`}
                                    onClick={() => deleteBook(book)}
                                    disabled={loading}
                                  >
                                    Delete book
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="small text-muted">
                            {work.books.length ? 'Edition linked' : 'No edition linked'}
                          </div>
                        )}
                      </div>
                      <div className="d-flex flex-column gap-1 align-self-start">
                        <button className="btn btn-sm btn-outline-primary" type="button" onClick={() => beginExistingWorkEdit(work)} disabled={loading}>
                          Edit category
                        </button>
                        <button
                          className="btn btn-sm btn-outline-primary"
                          type="button"
                          onClick={() => toggleEditionLinker(work)}
                          disabled={loading}
                        >
                          Link editions
                        </button>
                        <button className="btn btn-sm btn-outline-danger" type="button" onClick={() => deleteWork(work)} disabled={loading}>
                          Remove Work
                        </button>
                      </div>
                    </div>
                    {linkingWorkId === work.id && (
                      <div className="mt-3">
                        <form className="input-group input-group-sm mb-2" onSubmit={searchEditionsToLink}>
                          <input
                            className="form-control"
                            aria-label={`Search editions for ${work.title}`}
                            placeholder="Search title, author, ISBN, or EAN"
                            value={linkBookSearch}
                            onChange={(event) => setLinkBookSearch(event.target.value)}
                          />
                          <button className="btn btn-outline-secondary" type="submit" disabled={loading}>Search</button>
                        </form>
                        {linkBookResults.map((book) => (
                          <div className="form-check" key={book.uid}>
                            <input
                              className="form-check-input"
                              type="checkbox"
                              id={`existing-work-book-${work.id}-${book.uid}`}
                              checked={linkBookUids.includes(book.uid)}
                              onChange={() => toggleValue(linkBookUids, setLinkBookUids, book.uid)}
                            />
                            <label className="form-check-label" htmlFor={`existing-work-book-${work.id}-${book.uid}`}>
                              {book.title} · {book.author || 'Unknown author'} · ISBN {book.isbn || '—'} · {book.uid}
                            </label>
                          </div>
                        ))}
                        <button className="btn btn-sm btn-success mt-2" type="button" onClick={() => saveEditionLinks(work)} disabled={loading || !linkBookUids.length}>
                          Save edition links
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mb-0 mt-3 text-muted">No reviewed Works have been added yet.</p>
            )}
          </details>
        </div>
      </div>

      <Modal show={Boolean(editingExistingWork)} onHide={() => setEditingExistingWork(null)}>
        <Modal.Header closeButton>
          <Modal.Title>Edit Work category</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="mb-2">{editingExistingWork?.title}</p>
          <label className="form-label" htmlFor="catalog-edit-work-type">Category</label>
          <select
            id="catalog-edit-work-type"
            className="form-select"
            value={editingExistingWorkType}
            onChange={(event) => setEditingExistingWorkType(event.target.value)}
          >
            <option value="">Uncategorized</option>
            {workTypes.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
        </Modal.Body>
        <Modal.Footer>
          <button className="btn btn-outline-secondary" type="button" onClick={() => setEditingExistingWork(null)}>Cancel</button>
          <button className="btn btn-primary" type="button" onClick={saveExistingWorkEdit} disabled={loading}>
            {loading ? 'Saving...' : 'Save category'}
          </button>
        </Modal.Footer>
      </Modal>
    </section>
  );
};

export default WorkCatalog;
