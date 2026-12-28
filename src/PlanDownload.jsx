import { photos } from './data';
import { yearLabel } from './mapArchive';

export function PlanDownload({ year }) {
  const { url, original, originalBytes } = photos[year];
  const size = (originalBytes / 1048576).toLocaleString('ru', { maximumFractionDigits: 1 }) + ' МБ';
  const label = 'Скачать оригинал · ' + yearLabel(year) + ' · JPG · ' + size;
  const filename = 'voronezh-' + yearLabel(year) + (year === 1989 ? '-buslov-cc-by-sa-3.0' : '') + '.jpg';
  const props = { className: 'planDownload', title: label, 'aria-label': label };
  const icon = (
    <>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
      </svg>
      <small>{size}</small>
    </>
  );
  if (!url.startsWith('data:')) {
    return <a {...props} href={original || url} download={filename}>{icon}</a>;
  }
  function saveEmbedded() {
    const scan = document.getElementById('plan-file-' + year);
    const link = document.createElement('a');
    link.download = filename;
    link.href = scan ? 'data:image/jpeg;base64,' + scan.textContent : url;
    link.click();
  }
  return <button type="button" {...props} onClick={saveEmbedded}>{icon}</button>;
}
