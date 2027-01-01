import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AuthorWorksView, { getSurname } from '../AuthorWorksView';

const author = {
  id: 'author-1',
  name: 'Charles Dickens',
  sortName: 'Dickens, Charles',
  wikipediaPageTitle: 'Charles Dickens'
};

test('sorts authors by surname', () => {
  expect(getSurname({ name: 'Charles Dickens', sortName: 'Dickens, Charles' })).toBe('Dickens');
  expect(getSurname({ name: 'Herman Melville' })).toBe('Melville');
});

test('limits collapsed author biography to the portrait height, provides More and Less buttons, and puts Wikipedia bio under the image', async () => {
  const originalFetch = global.fetch;
  const imageBounds = jest.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect')
    .mockReturnValue({ height: 160 });
  global.fetch = jest.fn(async (url) => {
    if (url === '/api/catalog/works') return { ok: true, json: async () => [] };
    if (url === '/api/catalog/work-types') return { ok: true, json: async () => ['Novel'] };
    if (url === '/api/catalog/wikipedia/summary?pageTitle=Charles%20Dickens') {
      return { ok: true, json: async () => ({
        extract: 'Author biography.',
        thumbnail: 'author.jpg',
        url: 'https://en.wikipedia.org/wiki/Charles_Dickens'
      }) };
    }
    throw new Error(`Unexpected request: ${url}`);
  });

  try {
    render(<AuthorWorksView author={author} editMode={false} />);
    const biography = await screen.findByText('Author biography.');
    await waitFor(() => expect(biography).toHaveStyle({ maxHeight: '160px' }));
    const imageColumn = screen.getByRole('img', { name: 'Charles Dickens' }).parentElement;
    const wikipediaLink = within(imageColumn).getByRole('link', { name: 'Wikipedia bio' });
    expect(wikipediaLink).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Charles_Dickens');

    const moreButton = screen.getByRole('button', { name: 'More' });
    expect(moreButton).toHaveClass('btn-outline-secondary');
    fireEvent.click(moreButton);
    expect(biography).toHaveClass('is-expanded');
    expect(biography).not.toHaveStyle({ maxHeight: '160px' });

    fireEvent.click(screen.getByRole('button', { name: 'Less' }));
    expect(biography).toHaveClass('is-collapsed');
  } finally {
    global.fetch = originalFetch;
    imageBounds.mockRestore();
  }
});

test('shows author Works chronologically with categories, first edition covers, and the edition summary modal', async () => {
  const originalFetch = global.fetch;
  const onOpenSpineCrop = jest.fn();
  const works = [
    {
      id: 'later',
      title: 'Later Work',
      workType: 'Nonfiction',
      releaseDate: '1859',
      sourceUrl: 'https://en.wikipedia.org/wiki/A_Tale_of_Two_Cities',
      authors: [author],
      books: [
        { uid: 'edition-later', title: 'Later Work', isbn: '222', image: 'later-cover.jpg', publicationDate: '1900' }
      ]
    },
    {
      id: 'middle',
      title: 'Middle Work',
      workType: 'Collection',
      releaseDate: '1850',
      authors: [author],
      books: []
    },
    {
      id: 'earlier',
      title: 'Earlier Work',
      workType: 'Novel',
      releaseDate: '1843',
      sourceUrl: 'https://en.wikipedia.org/wiki/A_Christmas_Carol',
      authors: [author],
      books: [
        { uid: 'edition-first', title: 'Earlier Work First Edition', isbn: '111', image: 'first-cover.jpg', publicationDate: '1843', book: { SeriesId: 'PCD', PublicationYear: '1843/1845' } },
        { uid: 'edition-reprint', title: 'Earlier Work Reprint', isbn: '333', image: 'reprint-cover.jpg', publicationDate: '1900' }
      ]
    },
    {
      id: 'uncategorized',
      title: 'Uncategorized Work',
      releaseDate: '1860',
      workType: 'Uncategorized',
      authors: [author],
      books: []
    }
  ];
  global.fetch = jest.fn(async (url) => {
    if (url === '/api/catalog/works') {
      return { ok: true, json: async () => works };
    }
    if (url === '/api/catalog/wikipedia/summary?pageTitle=Charles%20Dickens') {
      return { ok: true, json: async () => ({ extract: 'Author biography.', thumbnail: 'author.jpg', url: 'https://en.wikipedia.org/wiki/Charles_Dickens' }) };
    }
    if (url === '/api/catalog/wikipedia/summary?pageTitle=A%20Christmas%20Carol') {
      return { ok: true, json: async () => ({ extract: 'Work summary.', url: 'https://en.wikipedia.org/wiki/A_Christmas_Carol' }) };
    }
    throw new Error(`Unexpected request: ${url}`);
  });

  try {
    render(
      <AuthorWorksView
        author={author}
        onOpenSpineCrop={onOpenSpineCrop}
        editMode
        seriesOptions={[{ id: 'PCD', name: 'Penguin Classics Deluxe', spineMode: 'pcd-crop' }]}
      />
    );

    expect(await screen.findByText('Author biography.')).toBeInTheDocument();
    expect(screen.getByText('Author biography.')).toHaveClass('is-collapsed');
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByText('Author biography.')).toHaveClass('is-expanded');
    expect(screen.getByRole('button', { name: 'Less' })).toBeInTheDocument();
    const authorSection = screen.getByLabelText('Works by Charles Dickens');
    const desktopWorks = authorSection.querySelector('.title-row-desktop');
    const workButtons = within(desktopWorks).getAllByRole('button', { name: /Open/ });
    expect(workButtons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Open Earlier Work, 1843',
      'Open Middle Work, 1850',
      'Open Later Work, 1859',
      'Open Uncategorized Work, 1860'
    ]);
    expect(Array.from(desktopWorks.querySelectorAll('.book-title-subtitle')).map((element) => element.textContent)).toEqual([
      'Novel',
      'Collection',
      'Nonfiction'
    ]);
    expect(within(workButtons[0]).getByAltText('Earlier Work')).toHaveAttribute('src', 'first-cover.jpg');

    fireEvent.click(workButtons[0]);
    expect(await screen.findByText('Work summary.')).toBeInTheDocument();
    expect(screen.getByText('Linked editions (2)')).toBeInTheDocument();
    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelectorAll('.book')).toHaveLength(2);
    expect(dialog.querySelectorAll('.book-container-no-hover')).toHaveLength(2);
    expect(within(dialog).getByText('Series: Penguin Classics Deluxe')).toBeInTheDocument();
    expect(within(dialog).getAllByText('Earlier Work First Edition')).not.toHaveLength(0);
    expect(within(dialog).getAllByText('Earlier Work Reprint')).not.toHaveLength(0);
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Edit' })[0]);
    expect(await screen.findByText('Edit Book')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open Spine Crop Tool' }));
    expect(onOpenSpineCrop).toHaveBeenCalledWith('edition-first');
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/catalog/wikipedia/summary?pageTitle=A%20Christmas%20Carol'));
  } finally {
    global.fetch = originalFetch;
  }
});

test('hides edition date, Work year, and ISBN in Edit Mode but keeps Series visible', async () => {
  const originalFetch = global.fetch;
  const edition = {
    uid: 'edition-edit-mode',
    title: 'Linked Edition',
    isbn: '9781234567890',
    image: 'linked-edition.jpg',
    publicationDate: 'Sep-20',
    book: {
      Series: 'Oxford Worlds Classics',
      SeriesId: 'OWC',
      PublicationYear: '1847'
    }
  };
  const work = {
    id: 'work-edit-mode',
    title: 'Linked Work',
    releaseDate: '1847',
    authors: [author],
    books: [edition]
  };
  global.fetch = jest.fn(async (url) => {
    if (url === '/api/catalog/works') return { ok: true, json: async () => [work] };
    if (url === '/api/catalog/work-types') return { ok: true, json: async () => ['Novel'] };
    if (url === '/api/catalog/wikipedia/summary?pageTitle=Linked%20Work') {
      return { ok: true, json: async () => ({}) };
    }
    throw new Error(`Unexpected request: ${url}`);
  });

  try {
    render(
      <AuthorWorksView
        author={author}
        editMode
        seriesOptions={[{ id: 'OWC', name: 'Oxford Worlds Classics' }]}
      />
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Open Linked Work, 1847' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Series: Oxford Worlds Classics')).toBeInTheDocument();
    expect(within(dialog).queryByText('Sep-20')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Work publication year: 1847')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('ISBN 9781234567890')).not.toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
  }
});

test('edits author details and recategorizes a Work using saved category types', async () => {
  const originalFetch = global.fetch;
  const calls = [];
  const work = {
    id: 'work-edit',
    title: 'The Raven',
    workType: 'Novel',
    releaseDate: '1845',
    authors: [author],
    books: []
  };
  global.fetch = jest.fn(async (url, options = {}) => {
    calls.push({ url, options });
    if (url === '/api/catalog/works') return { ok: true, json: async () => [work] };
    if (url === '/api/catalog/work-types') return { ok: true, json: async () => ['Novel', 'Poetry'] };
    if (url.startsWith('/api/catalog/wikipedia/summary')) return { ok: true, json: async () => ({}) };
    if (url === '/api/catalog/authors/author-1' || url === '/api/catalog/works/work-edit') {
      return { ok: true, json: async () => ({}) };
    }
    throw new Error(`Unexpected request: ${url}`);
  });

  try {
    render(<AuthorWorksView author={author} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit author' }));
    fireEvent.change(screen.getByLabelText('Author name'), { target: { value: 'Edgar Allan Poe' } });
    fireEvent.change(screen.getByLabelText('Sort name'), { target: { value: 'Poe, Edgar Allan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save author' }));
    await waitFor(() => expect(calls).toContainEqual(expect.objectContaining({
      url: '/api/catalog/authors/author-1',
      options: expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ authorIds: ['author-1'], name: 'Edgar Allan Poe', sortName: 'Poe, Edgar Allan' })
      })
    })));

    fireEvent.click((await screen.findAllByRole('button', { name: 'Edit The Raven category' }))[0]);
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Poetry' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save category' }));
    await waitFor(() => expect(calls).toContainEqual(expect.objectContaining({
      url: '/api/catalog/works/work-edit',
      options: expect.objectContaining({ method: 'PUT', body: JSON.stringify({ workType: 'Poetry' }) })
    })));
  } finally {
    global.fetch = originalFetch;
  }
});
