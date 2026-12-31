/**
 * Typing where you are, rather than what a book is called.
 *
 * "John 3" and "1 Sam 17:4" are how people say where they are in the Bible,
 * and this field used to answer both with "No book matches" — it compared the
 * text against book NAMES, and a name never has a number after it. The parser
 * the search box already used answers it here too, so one spelling cannot work
 * in one place and fail in the other.
 *
 * What is deliberately NOT done: a bare book name is left to the list. "1
 * Samuel" already shows one book, one tap away, and offering "Go to 1 Samuel
 * 1" beside it would be two answers to one question with the wrong one first.
 */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import BrowseView from './BrowseView';
import { RouterProvider } from '../app/router';

function renderBrowse() {
  window.location.hash = '#/bible';
  return render(
    <RouterProvider>
      <BrowseView />
    </RouterProvider>,
  );
}

const field = () => screen.getByLabelText('Find a book, or type a reference');
const goTo = () => screen.queryByRole('link', { name: /^Go to / });

afterEach(cleanup);

describe('a reference, typed into the Bible', () => {
  it('offers the place it names', async () => {
    renderBrowse();
    await screen.findByRole('heading', { level: 1, name: 'The Bible' });

    fireEvent.change(field(), { target: { value: 'John 3' } });
    await waitFor(() => expect(goTo()).toBeInTheDocument());
    expect(goTo()).toHaveTextContent('Go to John 3');
    expect(goTo()?.getAttribute('href')).toMatch(/^#\/(passage|book)\/john/);
  });

  it('understands an abbreviated book and a verse', async () => {
    renderBrowse();
    await screen.findByRole('heading', { level: 1, name: 'The Bible' });

    fireEvent.change(field(), { target: { value: '1 Sam 17:4' } });
    await waitFor(() => expect(goTo()).toBeInTheDocument());
    expect(goTo()).toHaveTextContent('1 Samuel 17:4');
    expect(goTo()?.getAttribute('href')).toMatch(/^#\/(passage|book)\/1-samuel/);
  });

  it('goes there when the field is submitted', async () => {
    renderBrowse();
    await screen.findByRole('heading', { level: 1, name: 'The Bible' });

    fireEvent.change(field(), { target: { value: 'John 3' } });
    await waitFor(() => expect(goTo()).toBeInTheDocument());
    const destination = goTo()!.getAttribute('href')!;

    fireEvent.submit(field().closest('form')!);
    await waitFor(() => expect(window.location.hash).toBe(destination));
  });

  it('leaves a bare book name to the list', async () => {
    renderBrowse();
    await screen.findByRole('heading', { level: 1, name: 'The Bible' });

    fireEvent.change(field(), { target: { value: '1 Samuel' } });
    await waitFor(() =>
      expect(screen.getByRole('link', { name: /1 Samuel/ })).toBeInTheDocument(),
    );
    expect(goTo()).toBeNull();
  });

  it('says nothing about a reference when the text is not one', async () => {
    renderBrowse();
    await screen.findByRole('heading', { level: 1, name: 'The Bible' });

    fireEvent.change(field(), { target: { value: 'zzzz' } });
    await waitFor(() => expect(screen.getByText(/No book matches/)).toBeInTheDocument());
    expect(goTo()).toBeNull();
  });

  it('does not guess a destination from a book name on submit', async () => {
    renderBrowse();
    await screen.findByRole('heading', { level: 1, name: 'The Bible' });
    const before = window.location.hash;

    fireEvent.change(field(), { target: { value: 'Ruth' } });
    fireEvent.submit(field().closest('form')!);

    await waitFor(() => expect(screen.getByRole('link', { name: /Ruth/ })).toBeInTheDocument());
    expect(window.location.hash).toBe(before);
  });
});
