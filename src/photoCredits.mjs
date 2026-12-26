export function displayAuthor(author) {
  return /^unknown author(?:\s*unknown author)?$/i.test(author) ? 'Автор неизвестен' : author;
}

export function editionNote(card) {
  return card?.publication === 'unverified' ? 'Сведения об издании не подтверждены независимо.' : '';
}

export function archiveCredit(frame, credits) {
  if (frame[6]) return frame.slice(6, 9);
  const [author, code] = credits[frame[0]] || [];
  if (!code) return [];
  if (code === 'pd') return [author, 'Public domain', ''];
  const zero = code === 'zero/1.0';
  return [
    author,
    zero ? 'CC0' : 'CC ' + code.replace('/', ' ').toUpperCase(),
    'https://creativecommons.org/' + (zero ? 'publicdomain/' : 'licenses/') + code + '/',
  ];
}

export function licenseName(label) {
  if (label === 'FAL') return 'FAL 1.3';
  if (label === 'Attribution') return 'С указанием авторства';
  if (label === 'Public domain') return 'Общественное достояние по данным источника';
  return label;
}
