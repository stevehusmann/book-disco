import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';

const enableEditMode = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Edit Mode: Off' }));
};

test('opens series management settings', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn((url) => Promise.resolve({
    ok: true,
    json: async () => url === '/api/series' ? [] : { books: [], total: 0, pageCount: 1 }
  }));
  render(<App />);
  enableEditMode();
  fireEvent.click(screen.getByRole('button', { name: 'Manage Series' }));
  expect(await screen.findByLabelText('Height / width ratio')).toBeInTheDocument();
  expect(screen.getByLabelText('Thickness multiplier')).toHaveValue(1);
  expect(screen.getByLabelText('Spine rendering')).toBeInTheDocument();
  global.fetch = originalFetch;
});

test('orders the primary Add Book fields and previews the entered image URL', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async (url) => {
    if (url === '/api/series') return { ok: true, json: async () => [{ id: 'PC', name: 'Penguin Classics' }] };
    if (url === '/api/catalog/authors' || url === '/api/catalog/book-work-links') {
      return { ok: true, json: async () => [] };
    }
    if (url.startsWith('/api/books?')) return { ok: true, json: async () => ({ books: [], total: 0, pageCount: 1 }) };
    return { ok: true, json: async () => ({}) };
  });

  try {
    render(<App />);
    enableEditMode();
    fireEvent.click(screen.getByRole('button', { name: 'Add Book' }));

    const dialog = await screen.findByRole('dialog');
    const fieldLabels = Array.from(dialog.querySelectorAll('label')).map((label) => label.textContent.trim());
    expect(fieldLabels.slice(0, 8)).toEqual([
      'Title',
      'Alpha Title',
      'Author',
      'Alpha Author',
      'Image URL',
      'ISBN',
      'Website URL',
      'Series'
    ]);

    fireEvent.change(within(dialog).getByLabelText('Image URL'), {
      target: { value: 'https://example.com/book-cover.jpg' }
    });
    expect(within(dialog).getByRole('img', { name: 'Book cover preview' }))
      .toHaveAttribute('src', 'https://example.com/book-cover.jpg');
  } finally {
    global.fetch = originalFetch;
  }
});

test('lists and deletes books that are not displayed', async () => {
  const book = { _uid: 'hardcover-book', Title: 'Hidden Hardcover', Author: 'A. Writer', BINDING: 'hbk' };
  const originalFetch = global.fetch;
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  global.fetch = jest.fn((url, options) => {
    if (url === '/api/books/not-displayed') {
      return Promise.resolve({ ok: true, json: async () => [book] });
    }
    if (url.startsWith('/api/books?')) {
      return Promise.resolve({ ok: true, json: async () => ({ books: [], total: 0, pageCount: 1 }) });
    }
    if (url === '/api/series') {
      return Promise.resolve({ ok: true, json: async () => [] });
    }
    if (url === '/api/books/hardcover-book' && options?.method === 'DELETE') {
      return Promise.resolve({ ok: true });
    }
    return Promise.resolve({ ok: true, json: async () => ({}) });
  });

  try {
    render(<App />);
    enableEditMode();
    fireEvent.click(screen.getByRole('button', { name: 'Manage Undisplayed Books' }));
    expect(await screen.findByText('Hidden Hardcover')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await screen.findByText('All book records are currently eligible for display.');
    expect(global.fetch).toHaveBeenCalledWith('/api/books/hardcover-book', { method: 'DELETE' });
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Hidden Hardcover'));
  } finally {
    global.fetch = originalFetch;
    confirm.mockRestore();
  }
});

test('deletes a book record from the main library', async () => {
  const book = { _uid: 'library-book', Title: 'Example Library Book', Author: 'A. Writer' };
  const originalFetch = global.fetch;
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  let deleted = false;
  global.fetch = jest.fn(async (url, options) => {
    if (url.startsWith('/api/books?')) {
      return { ok: true, json: async () => ({ books: deleted ? [] : [book], total: deleted ? 0 : 1, pageCount: 1 }) };
    }
    if (url === '/api/series') return { ok: true, json: async () => [] };
    if (url === '/api/catalog/authors') return { ok: true, json: async () => [] };
    if (url === '/api/books/library-book' && options?.method === 'DELETE') {
      deleted = true;
      return { ok: true, status: 204 };
    }
    return { ok: true, json: async () => ({}) };
  });

  try {
    render(<App />);
    enableEditMode();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Delete Example Library Book from database' }))[0]);
    expect(await screen.findByText('0 Books')).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith('/api/books/library-book', { method: 'DELETE' });
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Example Library Book'));
  } finally {
    global.fetch = originalFetch;
    confirm.mockRestore();
  }
});

test('opens the linked Work when an edition is clicked', async () => {
  const author = {
    id: 'dickens',
    name: 'Charles Dickens',
    sortName: 'Dickens, Charles',
    hasLinkedWorks: true,
    hasLinkedEditions: true
  };
  const book = {
    _uid: 'edition-great-expectations',
    Title: 'Great Expectations',
    Author: 'Charles Dickens',
    AlphaAuthor: 'Dickens',
    Image: 'great-expectations.jpg',
    SeriesId: 'PC',
    BINDING: 'pbk',
    PAGINATION: 500
  };
  const work = {
    id: 'work-great-expectations',
    title: 'Great Expectations',
    releaseDate: '1861',
    sourceUrl: 'https://en.wikipedia.org/wiki/Great_Expectations',
    authors: [{ id: author.id, name: author.name }],
    books: [{
      uid: book._uid,
      title: book.Title,
      isbn: '111',
      image: book.Image,
      publicationDate: '1861',
      book
    }]
  };
  const originalFetch = global.fetch;
  global.fetch = jest.fn((url) => {
    if (url === '/api/catalog/book-work-links') {
      return Promise.resolve({ ok: true, json: async () => [{ bookUid: book._uid, workId: work.id, authorId: author.id }] });
    }
    if (url === '/api/catalog/authors') return Promise.resolve({ ok: true, json: async () => [author] });
    if (url === '/api/catalog/works') return Promise.resolve({ ok: true, json: async () => [work] });
    if (url === '/api/catalog/work-types') return Promise.resolve({ ok: true, json: async () => ['Novel'] });
    if (url.startsWith('/api/catalog/wikipedia/summary?pageTitle=')) {
      return Promise.resolve({ ok: true, json: async () => ({ extract: 'A novel by Charles Dickens.' }) });
    }
    if (url === '/api/series') return Promise.resolve({ ok: true, json: async () => [] });
    if (url.startsWith('/api/books?')) {
      return Promise.resolve({ ok: true, json: async () => ({ books: [book], total: 1, pageCount: 1 }) });
    }
    return Promise.resolve({ ok: true, json: async () => ({}) });
  });

  try {
    render(<App />);
    await screen.findByRole('option', { name: 'Charles Dickens' });
    fireEvent.click((await screen.findAllByRole('button', { name: 'Open Work view for Great Expectations' }))[0]);
    expect(await screen.findByText('Linked editions (1)')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
  }
});

test('adds a book from an author Work with prefilled metadata and links it to that Work', async () => {
  const author = {
    id: 'dickens',
    name: 'Charles Dickens',
    sortName: 'Dickens, Charles',
    wikipediaPageTitle: 'Charles Dickens',
    hasLinkedWorks: true,
    hasLinkedEditions: true
  };
  const work = {
    id: 'work-great-expectations',
    title: 'Great Expectations',
    releaseDate: '1861',
    authors: [{ id: author.id, name: author.name }],
    books: []
  };
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async (url, options = {}) => {
    if (url === '/api/catalog/authors') return { ok: true, json: async () => [author] };
    if (url === '/api/catalog/book-work-links') return { ok: true, json: async () => [] };
    if (url === '/api/catalog/works') return { ok: true, json: async () => [work] };
    if (url === '/api/catalog/work-types') return { ok: true, json: async () => ['Novel'] };
    if (url.startsWith('/api/catalog/wikipedia/summary?pageTitle=')) {
      return { ok: true, json: async () => ({ extract: 'A novel by Charles Dickens.' }) };
    }
    if (url === '/api/series') return { ok: true, json: async () => [] };
    if (url.startsWith('/api/books?')) return { ok: true, json: async () => ({ books: [], total: 0, pageCount: 1 }) };
    if (url === '/api/books' && options.method === 'POST') {
      return { ok: true, json: async () => ({ _uid: 'new-edition', ...JSON.parse(options.body) }) };
    }
    if (url === `/api/catalog/works/${work.id}/relationships` && options.method === 'POST') {
      return { ok: true, status: 204 };
    }
    throw new Error(`Unexpected request: ${url}`);
  });

  try {
    render(<App />);
    enableEditMode();
    const authorSelect = await screen.findByLabelText('Authors:');
    await screen.findByRole('option', { name: 'Charles Dickens' });
    fireEvent.change(authorSelect, { target: { value: author.id } });
    const workButton = (await screen.findAllByRole('button', { name: /Open Great Expectations/ }))[0];
    fireEvent.click(workButton);

    fireEvent.click(await screen.findByRole('button', { name: 'Add Book to this Work' }));
    const titleInput = await screen.findByLabelText('Title');
    const addBookDialog = titleInput.closest('.modal');
    expect(within(addBookDialog).getByLabelText('Title')).toHaveValue('Great Expectations');
    expect(within(addBookDialog).getByLabelText('Alpha Title')).toHaveValue('Great Expectations');
    expect(within(addBookDialog).getByLabelText('Author')).toHaveValue('Charles Dickens');
    expect(within(addBookDialog).getByLabelText('Alpha Author')).toHaveValue('Dickens, Charles');

    fireEvent.click(within(addBookDialog).getByRole('button', { name: 'Add Book' }));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(
      `/api/catalog/works/${work.id}/relationships`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ bookUids: ['new-edition'] })
      })
    ));
  } finally {
    global.fetch = originalFetch;
  }
});

test('lists authors with linked editions alphabetically by surname and shows the selected author works', async () => {
  const authors = [
    { id: 'melville', name: 'Herman Melville', sortName: 'Melville, Herman', wikipediaPageTitle: 'Herman Melville', hasLinkedWorks: true, hasLinkedEditions: true },
    { id: 'dickens', name: 'Charles Dickens', sortName: 'Dickens, Charles', wikipediaPageTitle: 'Charles Dickens', hasLinkedWorks: true, hasLinkedEditions: true },
    { id: 'dickens-duplicate', name: ' Charles  Dickens ', sortName: 'Dickens, Charles', hasLinkedWorks: true, hasLinkedEditions: true },
    { id: 'edition-only', name: 'Edition Only Author', sortName: 'Author, Edition Only', hasLinkedWorks: false, hasLinkedEditions: true },
    { id: 'unlinked', name: 'Unlinked Author', sortName: 'Author, Unlinked', hasLinkedWorks: false, hasLinkedEditions: false }
  ];
  const works = [{
    id: 'work-1',
    title: 'Great Expectations',
    releaseDate: '1861',
    sourceUrl: 'https://en.wikipedia.org/wiki/Great_Expectations',
    authors: [authors[2]],
    books: []
  }];
  const originalFetch = global.fetch;
  global.fetch = jest.fn((url) => {
    if (url === '/api/catalog/authors') return Promise.resolve({ ok: true, json: async () => authors });
    if (url === '/api/catalog/works') return Promise.resolve({ ok: true, json: async () => works });
    if (url === '/api/catalog/wikipedia/summary?pageTitle=Charles%20Dickens') {
      return Promise.resolve({ ok: true, json: async () => ({ extract: 'Biography', thumbnail: 'dickens.jpg' }) });
    }
    if (url === '/api/series') return Promise.resolve({ ok: true, json: async () => [] });
    if (url.startsWith('/api/books?')) {
      return Promise.resolve({ ok: true, json: async () => ({ books: [], total: 0, pageCount: 1 }) });
    }
    return Promise.resolve({ ok: true, json: async () => ({}) });
  });

  try {
    render(<App />);
    expect(screen.getByLabelText('Sort:')).toHaveValue('author-asc');
    const authorSelect = await screen.findByLabelText('Authors:');
    await screen.findByRole('option', { name: 'Charles Dickens' });
    const options = within(authorSelect).getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['Select an author', 'Charles Dickens', 'Herman Melville']);

    fireEvent.change(authorSelect, { target: { value: 'dickens' } });
    expect(await screen.findAllByText('Great Expectations')).not.toHaveLength(0);
    expect(await screen.findByAltText('Charles Dickens')).toHaveAttribute('src', 'dickens.jpg');

    fireEvent.click(screen.getByRole('button', { name: 'Clear author selection' }));
    expect(screen.getByLabelText('Authors:')).toHaveValue('');
    expect(await screen.findByText('0 Books')).toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
  }
});
