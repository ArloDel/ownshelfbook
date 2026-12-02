import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { BookType } from '../../src/domain/types';
import { useDataStore } from '../../src/store/dataStore';
import { SeriesGrid } from '../../src/ui/collection/SeriesGrid';
import { resetAll } from './helpers';

beforeEach(resetAll);

const onOpen = vi.fn();
const data = () => useDataStore.getState();

function Page({ query }: { query: string }) {
  const [type, setType] = useState<BookType>('komik');
  return <SeriesGrid type={type} onTypeChange={setType} query={query} onOpen={onOpen} />;
}

async function setup(query = '') {
  onOpen.mockClear();
  await data().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3, author: 'Kishimoto' });
  await data().addSeries({ series: 'Bleach', type: 'komik', from: 1, to: 2 });
  await data().addBook({ title: 'Laskar Pelangi', type: 'buku', author: 'Andrea Hirata' });
  const user = userEvent.setup();
  render(<Page query={query} />);
  return user;
}

const cards = () => screen.queryAllByRole('listitem').map((c) => c.textContent);

test('the Komik tab shows one card per series, the Buku tab the books', async () => {
  const user = await setup();
  expect(screen.getAllByRole('button', { name: /, \d+ buku/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Bleach, 2 buku', 'Naruto, 3 buku']);
  await user.click(screen.getByRole('tab', { name: 'Buku 1' }));
  expect(screen.getAllByRole('button', { name: /, \d+ buku/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Laskar Pelangi, 1 buku']);
});

test('a card shows the front cover of the lowest volume that has one', async () => {
  await setup();
  const v2 = data().books.find((b) => b.series === 'Naruto' && b.volume === 2)!;
  await act(() => data().setFront(v2.id, 'data:image/webp;base64,V2'));
  const card = screen.getByRole('button', { name: /^Naruto/ });
  expect(card.querySelector('img')).toHaveAttribute('src', 'data:image/webp;base64,V2');
  expect(screen.getByRole('button', { name: /^Bleach/ }).querySelector('img')).toBeNull();
});

test('a series with missing volumes is marked', async () => {
  await setup();
  await act(() => data().setLastPublished('Naruto', 5));
  expect(within(screen.getByRole('button', { name: 'Naruto, 3 buku, belum lengkap' })).getByText('Belum lengkap')).toBeInTheDocument();
  expect(screen.getAllByText('Belum lengkap')).toHaveLength(1);
});

test('clicking a card opens its series', async () => {
  const user = await setup();
  await user.click(screen.getByRole('button', { name: /^Naruto/ }));
  expect(onOpen).toHaveBeenCalledExactlyOnceWith('Naruto');
});

test('the query filters by name or author, and the tabs count what matches', async () => {
  await setup('kishimoto');
  expect(cards()).toHaveLength(1);
  expect(screen.getByRole('tab', { name: 'Komik 1' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Buku 0' })).toBeInTheDocument();
});

test('a query that only matches the other tab says so', async () => {
  await setup('laskar');
  expect(cards()).toEqual([]);
  expect(screen.getByText('Tidak ada komik yang cocok.')).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Buku 1' })).toBeInTheDocument();
});

test('a tab without any book says it is empty', async () => {
  render(<Page query="" />);
  expect(screen.getByText('Belum ada komik.')).toBeInTheDocument();
});

test('Tab goes from the tabs straight to the first card', async () => {
  const user = await setup();
  await user.click(screen.getByRole('tab', { name: 'Komik 2' }));
  await user.tab();
  expect(screen.getByRole('button', { name: /^Bleach/ })).toHaveFocus();
});

test('a card without a cover shows the series name in its place', async () => {
  await setup();
  expect(screen.getByRole('button', { name: /^Bleach/ }).querySelector('.volume-cover')).toHaveTextContent('Bleach');
});

test('with only buku owned, the Komik tab says there is no komik yet', async () => {
  await data().addBook({ title: 'Laskar Pelangi', type: 'buku' });
  render(<Page query="" />);
  expect(screen.getByText('Belum ada komik.')).toBeInTheDocument();
});
