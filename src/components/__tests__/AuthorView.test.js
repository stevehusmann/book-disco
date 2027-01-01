import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import AuthorView from '../AuthorView';

test('shows author book tiles in one horizontally scrolling row', () => {
  const books = [
    { _uid: 'jane-1', Title: 'First Jane Book', Author: 'Doe, Jane', SeriesId: 'OWC', Image: 'jane-1.jpg' },
    { _uid: 'jane-2', Title: 'Second Jane Book', Author: 'Doe, Jane', SeriesId: 'OWC', Image: 'jane-2.jpg' },
    { _uid: 'ann-1', Title: 'Ann Book', Author: 'Smith, Ann', SeriesId: 'BNC', Image: 'ann.jpg' }
  ];

  render(<AuthorView books={books} />);

  const authorRow = screen.getByLabelText('Author view books');
  expect(authorRow.querySelectorAll('.mobile-chevron-item')).toHaveLength(3);
  expect(authorRow.querySelectorAll('.author-mobile-col')).toHaveLength(3);
  expect(authorRow.querySelectorAll('.book-header-row')[0]).toHaveTextContent('Jane Doe');
  expect(authorRow.querySelectorAll('.book-header-row')[1]).toHaveTextContent('placeholder');
  expect(authorRow.querySelectorAll('.book-header-row')[2]).toHaveTextContent('Ann Smith');
  authorRow.querySelectorAll('.book-front img').forEach((image) => fireEvent.load(image));
  const covers = Array.from(authorRow.querySelectorAll('.book-front img'));
  expect(covers.map((image) => image.alt)).toContain('First Jane Book');
  expect(covers.map((image) => image.alt)).toContain('Second Jane Book');
  expect(covers.map((image) => image.alt)).toContain('Ann Book');
});

test('offers the spine crop tool from an eligible book edit dialog', () => {
  const onOpenSpineCrop = jest.fn();
  render(
    <AuthorView
      books={[{ _uid: 'pcd-book', Title: 'PCD Book', Author: 'Doe, Jane', SeriesId: 'PCD' }]}
      seriesOptions={[{ id: 'PCD', spineMode: 'pcd-crop' }]}
      onOpenSpineCrop={onOpenSpineCrop}
    />
  );

  fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Open Spine Crop Tool' }));

  expect(onOpenSpineCrop).toHaveBeenCalledWith('pcd-book');
});
