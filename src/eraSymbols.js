// Shared by the SVG badges and canvas map markers. Coordinates use a 64px square.
export const shield = 'M8 8Q32 0 56 8V32Q56 49 32 61Q8 49 8 32Z';
export const ink = '#472e20',
  gold = '#ffdf94',
  paper = '#fff8e6';
export const symbols = {
  Археология: {
    fill: '#804627',
    d: 'M1 22Q0 16 3 12C5 8 10 5 15 6Q22 1 25 9L26 12Q26 18 29 12L30 9Q33 9 31 16C30 21 25 22 22 18L21 27H16L15 21H10L8 27H3L4 18Z M20 11h2v2h-2Z',
  },
  Древность: {
    fill: '#a34b23',
    d: 'M10 1H22V4H20V6C29 1 33 12 24 16Q23 22 18 26V27L22 29V31H10V29L14 27V26Q9 22 8 16C-1 12 3 1 12 6V4H10Z M9 13Q3 6 10 8L12 9Z M23 13Q29 6 22 8L20 9Z M10 13H22V15H10Z M16 16L19 19L16 22L13 19Z',
  },
  Средневековье: {
    fill: '#574379',
    d: 'M2 29V16H5V19H8V16H10V13H8L15 5V1H23L21 3L23 5H17L24 13H22V16H24V19H27V16H30V29Z M13 30V24A3 3 0 0 1 19 24V28.9Z M15 14H17V18H15Z',
  },
  Царство: {
    fill: '#136251',
    d: 'M15 0H17V2H20V4H17V6L19 8C25 10 28 14 28 20Q32 24 29 28Q16 32 3 28Q0 24 4 20Q5 11 13 8L15 6V4H12V2H15Z M5 21Q16 17 27 21V23Q16 19 5 23Z M16 10L19 14L16 18L13 14Z',
  },
  Имперский: { fill: '#f7ce67', d: null },
  Революция: {
    fill: '#922042',
    d: 'M2 30L8 6L7 4L11 1L12 5L11 6C18 0 22 12 32 6L27 13L29 21C19 25 17 14 8 20L5 31Z M12 9L17 8L16 13L11 14Z',
  },
  Советский: {
    fill: '#b22a20',
    d: 'M16 0L20.5 10.5L32 11.6L23.3 19.3L25.9 31L16 25L6.1 31L8.7 19.3L0 11.6L11.5 10.5Z',
  },
  Современный: { stripes: ['#fff', '#0039a6', '#d52b1e'] },
};
