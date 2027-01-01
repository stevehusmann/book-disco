const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { createImageProxyHandler } = require('./backend/imageProxy');
const {
  createWorkRecord,
  addWorkRelationships,
  getWikipediaAuthorCandidates,
  getWikipediaPageSummary,
  getWikipediaWorks,
  initializeWorkCatalog,
  getWorkCategories,
  addWorkCategory,
  normalizeWorkCategory,
  removeWorkCategory,
  seedAuthorsFromList
} = require('./backend/workCatalog');

const app = express();
const port = process.env.PORT || 4000;
const dbPath = path.join(__dirname, 'data', 'books.db');
const seedPath = path.join(__dirname, 'public', 'BookList.json');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uid TEXT UNIQUE,
    title TEXT NOT NULL,
    full_title TEXT,
    author TEXT,
    series TEXT,
    series_id TEXT,
    isbn TEXT,
    ean TEXT,
    image TEXT,
    website TEXT,
    price TEXT,
    pagination TEXT,
    binding TEXT,
    alpha_author TEXT,
    alpha_title TEXT,
    spine_title TEXT,
    pcversion TEXT,
    description TEXT,
      goodreads TEXT,
    publication_date TEXT,
    original_publication_date TEXT,
    penguin_id TEXT,
    bic_subjects TEXT,
    bic_qualifiers TEXT,
    subject TEXT,
    illustrations TEXT,
    notes TEXT,
    authors_json TEXT,
    editors_json TEXT,
    translators_json TEXT,
    book_width TEXT,
    book_height TEXT,
    raw_json TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS series (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    height_width_ratio REAL,
    thickness_multiplier REAL NOT NULL DEFAULT 1.0,
    spine_mode TEXT NOT NULL DEFAULT 'automatic',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

const seriesColumns = db.prepare('PRAGMA table_info(series)').all().map((column) => column.name);
if (!seriesColumns.includes('thickness_multiplier')) {
  db.exec('ALTER TABLE series ADD COLUMN thickness_multiplier REAL NOT NULL DEFAULT 1.0');
}

const ensureBookColumns = () => {
  const columns = db.prepare('PRAGMA table_info(books)').all().map((column) => column.name);
  const addColumn = (name) => {
    if (!columns.includes(name)) {
      db.exec(`ALTER TABLE books ADD COLUMN ${name} TEXT`);
    }
  };

  addColumn('full_title');
  addColumn('book_width');
  addColumn('book_height');
  addColumn('pcversion');
  addColumn('description');
  addColumn('publication_date');
  addColumn('original_publication_date');
  addColumn('penguin_id');
    addColumn('goodreads');
  addColumn('bic_subjects');
  addColumn('bic_qualifiers');
  addColumn('subject');
  addColumn('illustrations');
  addColumn('notes');
  addColumn('authors_json');
  addColumn('editors_json');
  addColumn('translators_json');
};

ensureBookColumns();
initializeWorkCatalog(db);

const updateBook = db.prepare(`
  UPDATE books
  SET
    title = @title,
    full_title = @fullTitle,
    author = @author,
    series = @series,
    series_id = @seriesId,
    isbn = @isbn,
    ean = @ean,
    image = @image,
    website = @website,
    price = @price,
    pagination = @pagination,
    binding = @binding,
    alpha_author = @alphaAuthor,
    alpha_title = @alphaTitle,
    spine_title = @spineTitle,
    pcversion = @pcversion,
    description = @description,
      goodreads = @goodreads,
    publication_date = @publicationDate,
    original_publication_date = @originalPublicationDate,
    penguin_id = @penguinId,
    bic_subjects = @bicSubjects,
    bic_qualifiers = @bicQualifiers,
    subject = @subject,
    illustrations = @illustrations,
    notes = @notes,
    authors_json = @authorsJson,
    editors_json = @editorsJson,
    translators_json = @translatorsJson,
    book_width = @bookWidth,
    book_height = @bookHeight,
    raw_json = @raw_json,
    updated_at = CURRENT_TIMESTAMP
  WHERE uid = @uid
`);

const getBookByUid = db.prepare(`
  SELECT *
  FROM books
  WHERE uid = ?
`);

const upsertBook = db.prepare(`
  INSERT INTO books (
    uid,
    title,
    full_title,
    author,
    series,
    series_id,
    isbn,
    ean,
    image,
    website,
    price,
    pagination,
    binding,
    alpha_author,
    alpha_title,
    spine_title,
    pcversion,
    description,
      goodreads,
    publication_date,
    original_publication_date,
    penguin_id,
    bic_subjects,
    bic_qualifiers,
    subject,
    illustrations,
    notes,
    authors_json,
    editors_json,
    translators_json,
    book_width,
    book_height,
    raw_json,
    updated_at
  ) VALUES (
    @uid,
    @title,
    @fullTitle,
    @author,
    @series,
    @seriesId,
    @isbn,
    @ean,
    @image,
    @website,
    @price,
    @pagination,
    @binding,
    @alphaAuthor,
    @alphaTitle,
    @spineTitle,
    @pcversion,
    @description,
      @goodreads,
    @publicationDate,
    @originalPublicationDate,
    @penguinId,
    @bicSubjects,
    @bicQualifiers,
    @subject,
    @illustrations,
    @notes,
    @authorsJson,
    @editorsJson,
    @translatorsJson,
    @bookWidth,
    @bookHeight,
    @raw_json,
    CURRENT_TIMESTAMP
  )
  ON CONFLICT(uid) DO UPDATE SET
    title = COALESCE(books.title, excluded.title),
    full_title = COALESCE(books.full_title, excluded.full_title),
    author = COALESCE(books.author, excluded.author),
    series = COALESCE(books.series, excluded.series),
    series_id = COALESCE(books.series_id, excluded.series_id),
    isbn = COALESCE(books.isbn, excluded.isbn),
    ean = COALESCE(books.ean, excluded.ean),
    image = COALESCE(books.image, excluded.image),
    website = COALESCE(books.website, excluded.website),
    price = COALESCE(books.price, excluded.price),
    pagination = COALESCE(books.pagination, excluded.pagination),
    binding = COALESCE(books.binding, excluded.binding),
    alpha_author = COALESCE(books.alpha_author, excluded.alpha_author),
    alpha_title = COALESCE(books.alpha_title, excluded.alpha_title),
    spine_title = COALESCE(books.spine_title, excluded.spine_title),
    pcversion = COALESCE(books.pcversion, excluded.pcversion),
    description = COALESCE(books.description, excluded.description),
      goodreads = COALESCE(books.goodreads, excluded.goodreads),
    publication_date = COALESCE(books.publication_date, excluded.publication_date),
    original_publication_date = COALESCE(books.original_publication_date, excluded.original_publication_date),
    penguin_id = COALESCE(books.penguin_id, excluded.penguin_id),
    bic_subjects = COALESCE(books.bic_subjects, excluded.bic_subjects),
    bic_qualifiers = COALESCE(books.bic_qualifiers, excluded.bic_qualifiers),
    subject = COALESCE(books.subject, excluded.subject),
    illustrations = COALESCE(books.illustrations, excluded.illustrations),
    notes = COALESCE(books.notes, excluded.notes),
    authors_json = COALESCE(books.authors_json, excluded.authors_json),
    editors_json = COALESCE(books.editors_json, excluded.editors_json),
    translators_json = COALESCE(books.translators_json, excluded.translators_json),
    book_width = COALESCE(books.book_width, excluded.book_width),
    book_height = COALESCE(books.book_height, excluded.book_height),
    raw_json = COALESCE(books.raw_json, excluded.raw_json),
    updated_at = CURRENT_TIMESTAMP
`);

function rowToBook(row) {
  return row ? {
    _uid: row.uid,
    Title: row.title,
    FullTitle: row.full_title,
    Author: row.author,
    Series: row.series,
    SeriesId: row.series_id,
    ISBN: row.isbn,
    EAN: row.ean,
    Image: row.image,
    Website: row.website,
    Price: row.price,
    PAGINATION: row.pagination,
    BINDING: row.binding,
    AlphaAuthor: row.alpha_author,
    AlphaTitle: row.alpha_title,
    SpineTitle: row.spine_title,
    PCversion: row.pcversion,
    Description: row.description,
      GOODREADS: row.goodreads,
    PublicationDate: row.publication_date,
    OriginalPublicationDate: row.original_publication_date,
    PenguinID: row.penguin_id,
    BICSubjects: row.bic_subjects,
    BICQualifiers: row.bic_qualifiers,
    Subject: row.subject,
    Illustrations: row.illustrations,
    Notes: row.notes,
    Authors: parseJsonArray(row.authors_json),
    Editors: parseJsonArray(row.editors_json),
    Translators: parseJsonArray(row.translators_json),
    BookWidth: row.book_width,
    BookHeight: row.book_height,
  } : null;
}

const parseJsonArray = (value) => {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch (_err) {
    return String(value)
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
};

const toJsonText = (value) => {
  if (value == null || value === '') return '';
  return Array.isArray(value) || typeof value === 'object' ? JSON.stringify(value) : String(value);
};

const pickFirst = (...values) => values.find((value) => value !== undefined && value !== null && value !== '');

function toDbParams(book) {
  return {
    uid: book?._uid || book?.uid || book?.ISBN || book?.EAN || book?.Title,
    title: book?.Title || 'Untitled',
    fullTitle: pickFirst(book?.FullTitle, book?.['FULL TITLE'], book?.Title) || '',
    author: book?.Author || '',
    series: book?.Series || '',
    seriesId: book?.SeriesId || '',
    isbn: book?.ISBN || '',
    ean: book?.EAN || '',
    image: book?.Image || '',
    website: book?.Website || '',
    price: book?.Price || '',
    pagination: book?.PAGINATION || '',
    binding: book?.BINDING || '',
    alphaAuthor: book?.AlphaAuthor || '',
    alphaTitle: book?.AlphaTitle || '',
    spineTitle: book?.SpineTitle || '',
    pcversion: pickFirst(book?.PCversion, book?.PCVersion) || '',
    description: pickFirst(book?.Description, book?.DESCRIPTION) || '',
      goodreads: pickFirst(book?.GOODREADS, book?.GoodReads, book?.Goodreads) || '',
    publicationDate: pickFirst(book?.PublicationDate, book?.['PUB DATE']) || '',
    originalPublicationDate: pickFirst(book?.OriginalPublicationDate, book?.OriginalPublicationDate) || '',
    penguinId: pickFirst(book?.PenguinID, book?.PenguinId) || '',
    bicSubjects: pickFirst(book?.BICSubjects, book?.['BIC SUBJECTS']) || '',
    bicQualifiers: pickFirst(book?.BICQualifiers, book?.['BIC QUALIFIERS']) || '',
    subject: pickFirst(book?.Subject, book?.SUBJECT) || '',
    illustrations: pickFirst(book?.Illustrations, book?.ILLUSTRATIONS) || '',
    notes: pickFirst(book?.Notes, book?.['NOTES:']) || '',
    authorsJson: toJsonText(pickFirst(book?.Authors, book?.AUTHORS) || []),
    editorsJson: toJsonText(pickFirst(book?.Editors, book?.EDITORS) || []),
    translatorsJson: toJsonText(pickFirst(book?.Translators, book?.TRANSLATORS) || []),
    bookWidth: book?.BookWidth || '',
    bookHeight: book?.BookHeight || '',
    raw_json: JSON.stringify(book),
  };
}

function seedDatabaseFromJson() {
  if (!fs.existsSync(seedPath)) {
    return;
  }

  const books = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  const transaction = db.transaction((rows) => {
    for (const book of rows) {
      upsertBook.run(toDbParams(book));
    }
  });

  transaction(Array.isArray(books) ? books : []);
}

seedDatabaseFromJson();
seedAuthorsFromList(db, path.join(__dirname, 'public', 'AuthorList.json'));

const knownSeriesRatios = { OWC: 7.6875 / 5.1875, BNC: 8 / 5.25, PC: 7.75 / 5, PCD: 8.35 / 5.67 };
const existingSeries = db.prepare(`
  SELECT DISTINCT series_id AS id, COALESCE(NULLIF(series, ''), series_id) AS name
  FROM books
  WHERE COALESCE(series_id, '') <> ''
`).all();
const insertSeries = db.prepare(`
  INSERT OR IGNORE INTO series (id, name, height_width_ratio, spine_mode)
  VALUES (?, ?, ?, ?)
`);
const seedSeries = db.transaction((rows) => rows.forEach((series) => insertSeries.run(
  series.id,
  series.name,
  knownSeriesRatios[series.id] || null,
  series.id === 'PCD' ? 'pcd-crop' : 'automatic'
)));
seedSeries(existingSeries);

app.use(cors());
app.use(express.json());

app.get('/api/image-proxy', createImageProxyHandler);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/books', (_req, res) => {
  const rows = db.prepare(`
    SELECT *
    FROM books
    ORDER BY title COLLATE NOCASE ASC
  `).all();

  res.json(rows.map(rowToBook));
});

app.get('/api/books/not-displayed', (_req, res) => {
  const rows = db.prepare(`
    SELECT *
    FROM books
    WHERE NULLIF(TRIM(binding), '') IS NOT NULL
      AND LOWER(TRIM(binding)) <> 'pbk'
    ORDER BY title COLLATE NOCASE ASC
  `).all();

  res.json(rows.map(rowToBook));
});

app.get('/api/series', (_req, res) => {
  const rows = db.prepare('SELECT id, name, height_width_ratio, thickness_multiplier, spine_mode FROM series ORDER BY name COLLATE NOCASE').all();
  res.json(rows.map((row) => ({ id: row.id, name: row.name, heightWidthRatio: row.height_width_ratio, thicknessMultiplier: row.thickness_multiplier, spineMode: row.spine_mode })));
});

app.get('/api/catalog/authors', (_req, res) => {
  const authors = db.prepare(`
    SELECT authors.id, authors.name, authors.sort_name, authors.wikidata_qid,
      COUNT(DISTINCT author_works.work_id) AS work_count,
      COUNT(DISTINCT book_works.book_uid) AS edition_count
    FROM authors
    LEFT JOIN author_works ON author_works.author_id = authors.id
    LEFT JOIN book_works ON book_works.work_id = author_works.work_id
    GROUP BY authors.id
    ORDER BY authors.sort_name COLLATE NOCASE, authors.name COLLATE NOCASE
  `).all();
  res.json(authors.map((author) => ({
    id: author.id,
    name: author.name,
    sortName: author.sort_name,
    wikipediaPageTitle: author.wikipedia_page_title,
    wikipediaUrl: author.wikipedia_url,
    hasLinkedWorks: author.work_count > 0,
    hasLinkedEditions: author.edition_count > 0
  })));
});

app.put('/api/catalog/authors/:id', (req, res) => {
  const authorIds = [...new Set((Array.isArray(req.body?.authorIds) ? req.body.authorIds : [req.params.id])
    .map((id) => String(id || '').trim()).filter(Boolean))];
  const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ');
  const sortName = String(req.body?.sortName || '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 200 || sortName.length > 200 || !authorIds.includes(req.params.id)) {
    return res.status(400).json({ error: 'A valid author name and author IDs are required.' });
  }
  const update = db.transaction(() => {
    const placeholders = authorIds.map(() => '?').join(', ');
    const existing = db.prepare(`SELECT id FROM authors WHERE id IN (${placeholders})`).all(...authorIds);
    if (existing.length !== authorIds.length) throw new Error('One or more authors were not found.');
    db.prepare(`UPDATE authors SET name = ?, sort_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id IN (${placeholders})`)
      .run(name, sortName, ...authorIds);
  });
  try {
    update();
    return res.json({ id: req.params.id, name, sortName });
  } catch (error) {
    return res.status(error.message.includes('not found') ? 404 : 400).json({ error: error.message });
  }
});

app.get('/api/catalog/work-types', (_req, res) => {
  return res.json(getWorkCategories(db));
});

app.post('/api/catalog/work-types', (req, res) => {
  try {
    return res.status(201).json({ name: addWorkCategory(db, req.body?.name) });
  } catch (error) {
    const duplicate = /UNIQUE constraint failed/i.test(error.message);
    return res.status(duplicate ? 409 : 400).json({ error: duplicate ? 'That Work category already exists.' : error.message });
  }
});

app.delete('/api/catalog/work-types/:name', (req, res) => {
  try {
    const name = normalizeWorkCategory(req.params.name);
    const uncategorizedCount = removeWorkCategory(db, name);
    return res.json({ name, uncategorizedCount });
  } catch (error) {
    return res.status(error.message.includes('not found') ? 404 : 400).json({ error: error.message });
  }
});

app.put('/api/catalog/authors/:id/wikipedia', (req, res) => {
  const pageTitle = String(req.body?.wikipediaPageTitle || '').trim();
  if (!pageTitle) return res.status(400).json({ error: 'A Wikipedia page title is required.' });
  try {
    const result = db.prepare(`
      UPDATE authors SET wikipedia_page_title = ?, wikipedia_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(pageTitle, `https://en.wikipedia.org/wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`, req.params.id);
    if (!result.changes) return res.status(404).json({ error: 'Author not found.' });
    return res.json({ id: req.params.id, wikipediaPageTitle: pageTitle });
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'That Wikipedia page is already linked to another author.' });
    }
    throw error;
  }
});

app.get('/api/catalog/wikipedia/search', async (req, res) => {
  const search = String(req.query.q || '').trim().slice(0, 120);
  if (!search) return res.status(400).json({ error: 'Search text is required.' });
  try {
    return res.json(await getWikipediaAuthorCandidates(search));
  } catch (error) {
    console.error('Failed to search Wikipedia authors:', error);
    return res.status(502).json({ error: 'Wikipedia search is temporarily unavailable.' });
  }
});

app.get('/api/catalog/wikipedia/authors/works', async (req, res) => {
  const pageTitle = String(req.query.pageTitle || '').trim();
  if (!pageTitle || pageTitle.length > 300) return res.status(400).json({ error: 'A valid Wikipedia page title is required.' });
  try {
    return res.json(await getWikipediaWorks(pageTitle));
  } catch (error) {
    console.error(`Failed to load Wikipedia works for ${pageTitle}:`, error);
    const detail = error instanceof Error ? error.message : String(error);
    return res.status(502).json({ error: `Wikipedia works could not be loaded: ${detail}` });
  }
});

app.get('/api/catalog/wikipedia/summary', async (req, res) => {
  const pageTitle = String(req.query.pageTitle || '').trim();
  if (!pageTitle || pageTitle.length > 300) return res.status(400).json({ error: 'A valid Wikipedia page title is required.' });
  try {
    return res.json(await getWikipediaPageSummary(pageTitle));
  } catch (error) {
    console.error(`Failed to load Wikipedia summary for ${pageTitle}:`, error);
    const detail = error instanceof Error ? error.message : String(error);
    return res.status(502).json({ error: `Wikipedia summary could not be loaded: ${detail}` });
  }
});

app.get('/api/catalog/books', (req, res) => {
  const search = String(req.query.q || '').trim().slice(0, 120);
  const rows = search
    ? db.prepare(`
      SELECT uid, title, author, isbn FROM books
      WHERE title LIKE ? OR author LIKE ? OR isbn LIKE ?
      ORDER BY title COLLATE NOCASE LIMIT 100
    `).all(`%${search}%`, `%${search}%`, `%${search}%`)
    : [];
  res.json(rows.map((book) => ({ uid: book.uid, title: book.title, author: book.author, isbn: book.isbn })));
});

app.get('/api/catalog/works', (_req, res) => {
  const works = db.prepare(`
    SELECT works.*,
      (SELECT COUNT(*) FROM book_works WHERE book_works.work_id = works.id) AS book_count
    FROM works
    ORDER BY works.title COLLATE NOCASE
  `).all();
  const getAuthors = db.prepare(`
    SELECT authors.id, authors.name FROM authors
    JOIN author_works ON author_works.author_id = authors.id
    WHERE author_works.work_id = ? ORDER BY authors.sort_name COLLATE NOCASE
  `);
  const getBooks = db.prepare(`
    SELECT books.*, books.title, books.isbn, books.image, books.publication_date FROM books
    JOIN book_works ON book_works.book_uid = books.uid
    WHERE book_works.work_id = ? ORDER BY books.title COLLATE NOCASE
  `);
  res.json(works.map((work) => ({
    id: work.id,
    wikidataQid: work.wikidata_qid,
    sourceType: work.source_type,
    sourceId: work.source_id,
    title: work.title,
    workType: work.work_type,
    releaseDate: work.release_date,
    datePrecision: work.date_precision,
    sourceUrl: work.source_url,
    authors: getAuthors.all(work.id),
    books: getBooks.all(work.id).map((book) => ({
      uid: book.uid,
      title: book.title,
      isbn: book.isbn,
      image: book.image,
      publicationDate: book.publication_date,
      book: {
        ...JSON.parse(book.raw_json || '{}'),
        _uid: book.uid,
        Title: book.title,
        Author: book.author,
        ISBN: book.isbn,
        EAN: book.ean,
        Image: book.image,
        Series: book.series,
        SeriesId: book.series_id,
        PAGINATION: book.pagination,
        BINDING: book.binding,
        SpineTitle: book.spine_title,
        PublicationDate: book.publication_date,
        BookWidth: book.book_width,
        BookHeight: book.book_height
      }
    }))
  })));
});

app.post('/api/catalog/works', (req, res) => {
  try {
    const sourceId = String(req.body?.sourceId || '').trim();
    const sourceType = req.body?.sourceType === 'wikipedia' ? 'wikipedia' : 'wikidata';
    const existing = db.prepare('SELECT id FROM works WHERE source_type = ? AND source_id = ?').get(sourceType, sourceId);
    const id = createWorkRecord(db, req.body);
    const work = db.prepare('SELECT * FROM works WHERE id = ?').get(id);
    return res.status(existing ? 200 : 201).json({
      id: work.id,
      wikidataQid: work.wikidata_qid,
      sourceType: work.source_type,
      sourceId: work.source_id,
      title: work.title,
      workType: work.work_type,
      releaseDate: work.release_date,
      datePrecision: work.date_precision,
      sourceUrl: work.source_url
    });
  } catch (error) {
    const isConflict = error.code === 'SQLITE_CONSTRAINT_UNIQUE';
    return res.status(isConflict ? 409 : 400).json({ error: isConflict ? 'This source Work has already been imported.' : error.message });
  }
});

app.put('/api/catalog/works/:id', (req, res) => {
  const workType = String(req.body?.workType || '').trim() || null;
  if (workType && !getWorkCategories(db).includes(workType)) {
    return res.status(400).json({ error: 'Select a category from the Work category list.' });
  }
  const result = db.prepare('UPDATE works SET work_type = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(workType, req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Work not found.' });
  return res.json({ id: req.params.id, workType });
});

app.post('/api/catalog/works/:id/relationships', (req, res) => {
  try {
    addWorkRelationships(db, req.params.id, req.body);
    return res.status(204).end();
  } catch (error) {
    return res.status(error.message === 'Work not found.' ? 404 : 400).json({ error: error.message });
  }
});

app.delete('/api/catalog/works/:id', (req, res) => {
  const result = db.prepare('DELETE FROM works WHERE id = ?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Work not found.' });
  return res.status(204).end();
});

app.post('/api/series', (req, res) => {
  const id = String(req.body?.id || '').trim();
  const name = String(req.body?.name || '').trim();
  const ratio = req.body?.heightWidthRatio === '' || req.body?.heightWidthRatio == null ? null : Number(req.body.heightWidthRatio);
  const multiplier = req.body?.thicknessMultiplier == null || req.body?.thicknessMultiplier === '' ? 1 : Number(req.body.thicknessMultiplier);
  const spineMode = req.body?.spineMode === 'pcd-crop' ? 'pcd-crop' : 'automatic';
  if (!id || !name || (ratio != null && (!Number.isFinite(ratio) || ratio <= 0)) || !Number.isFinite(multiplier) || multiplier <= 0) {
    return res.status(400).json({ error: 'Series ID and name are required; ratio and multiplier must be positive when provided.' });
  }
  try {
    db.prepare('INSERT INTO series (id, name, height_width_ratio, thickness_multiplier, spine_mode) VALUES (?, ?, ?, ?, ?)')
      .run(id, name, ratio, multiplier, spineMode);
    const row = db.prepare('SELECT id, name, height_width_ratio, thickness_multiplier, spine_mode FROM series WHERE id = ?').get(id);
    return res.status(201).json({ id: row.id, name: row.name, heightWidthRatio: row.height_width_ratio, thicknessMultiplier: row.thickness_multiplier, spineMode: row.spine_mode });
  } catch (_error) {
    return res.status(409).json({ error: 'A series with this ID already exists.' });
  }
});

app.put('/api/series/:id', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const ratio = req.body?.heightWidthRatio === '' || req.body?.heightWidthRatio == null ? null : Number(req.body.heightWidthRatio);
  const multiplier = req.body?.thicknessMultiplier == null || req.body?.thicknessMultiplier === '' ? 1 : Number(req.body.thicknessMultiplier);
  const spineMode = req.body?.spineMode === 'pcd-crop' ? 'pcd-crop' : 'automatic';
  if (!name || (ratio != null && (!Number.isFinite(ratio) || ratio <= 0)) || !Number.isFinite(multiplier) || multiplier <= 0) {
    return res.status(400).json({ error: 'Series name is required; ratio and multiplier must be positive when provided.' });
  }
  const update = db.transaction(() => {
    const result = db.prepare('UPDATE series SET name = ?, height_width_ratio = ?, thickness_multiplier = ?, spine_mode = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(name, ratio, multiplier, spineMode, req.params.id);
    if (!result.changes) return null;
    db.prepare('UPDATE books SET series = ?, updated_at = CURRENT_TIMESTAMP WHERE series_id = ?').run(name, req.params.id);
    return db.prepare('SELECT id, name, height_width_ratio, thickness_multiplier, spine_mode FROM series WHERE id = ?').get(req.params.id);
  });
  const row = update();
  if (!row) return res.status(404).json({ error: 'Series not found.' });
  return res.json({ id: row.id, name: row.name, heightWidthRatio: row.height_width_ratio, thicknessMultiplier: row.thickness_multiplier, spineMode: row.spine_mode });
});

app.delete('/api/series/:id', (req, res) => {
  const remove = db.transaction(() => {
    db.prepare("UPDATE books SET series = '', series_id = '', updated_at = CURRENT_TIMESTAMP WHERE series_id = ?").run(req.params.id);
    return db.prepare('DELETE FROM series WHERE id = ?').run(req.params.id).changes;
  });
  if (!remove()) return res.status(404).json({ error: 'Series not found.' });
  return res.status(204).end();
});

app.delete('/api/books/:uid', (req, res) => {
  const deleted = db.prepare('DELETE FROM books WHERE uid = ?').run(req.params.uid);
  if (!deleted.changes) return res.status(404).json({ error: 'Book not found' });
  return res.status(204).end();
});

app.put('/api/books/:uid', (req, res) => {
  const uid = req.params.uid;
  const existing = getBookByUid.get(uid);

  if (!existing) {
    res.status(404).json({ error: 'Book not found' });
    return;
  }

  const existingBook = JSON.parse(existing.raw_json);
  const nextBook = { ...existingBook, ...req.body, _uid: uid };
  const params = toDbParams(nextBook);

  updateBook.run(params);

  res.json(rowToBook(getBookByUid.get(uid)));
});

app.post('/api/books', (req, res) => {
  const nextBook = {
    ...req.body,
    _uid: req.body?._uid || req.body?.uid || req.body?.ISBN || req.body?.EAN || `book-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  };
  const params = toDbParams(nextBook);

  upsertBook.run(params);

  res.status(201).json(rowToBook(getBookByUid.get(params.uid)));
});

app.listen(port, () => {
  console.log(`SQLite API listening on http://localhost:${port}`);
});