import { fireEvent, render, waitFor } from '@testing-library/react';
import BookItem from '../BookItem';

test('keeps the author-layout book hidden until its cover loads and its spine is aligned to the title', async () => {
  const getBoundingClientRect = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function getBounds() {
    if (this.classList.contains('book-stage-link')) {
      return { width: 300, height: 450, left: 0, right: 300, top: 0, bottom: 450 };
    }

    if (this.classList.contains('book-spine')) {
      const book = this.closest('.book');
      const offset = Number.parseFloat(book?.style.left) || 0;
      return { width: 20, height: 450, left: 20 + offset, right: 40 + offset, top: 0, bottom: 450 };
    }

    if (this.matches('.book-meta-row strong')) {
      return { width: 200, height: 30, left: 50, right: 250, top: 500, bottom: 530 };
    }

    return { width: 0, height: 0, left: 0, right: 0, top: 0, bottom: 0 };
  });

  try {
    const { container } = render(
      <BookItem
        book={{ Title: 'Sample Book', Image: 'sample-cover.jpg' }}
        layout="author"
        header="Charles Dickens"
      />
    );
    const book = container.querySelector('.book');
    const cover = container.querySelector('.book-front img');

    await waitFor(() => expect(book).toHaveStyle({ left: '30px', visibility: 'hidden' }));

    fireEvent.load(cover);
    await waitFor(() => expect(book).toHaveStyle({ left: '30px', visibility: 'visible' }));
  } finally {
    getBoundingClientRect.mockRestore();
  }
});
