import { useApp, Icon } from './ui';
import { avenue } from './data';
import { streetPath } from './street.mjs';

export function StreetLink({ compact = false }) {
  const { show, close, parentType } = useApp();
  function open(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    if (parentType === 'street') close();
    else show('street');
  }
  const web = /^https?:$/.test(location.protocol);
  const label = compact ? 'Все дома на проспекте' : 'Улица сквозь время · ' + avenue.length + ' мест';
  return (
    <a className="streetLink" href={web ? streetPath : '#street=prospekt-revolyutsii'} onClick={open}>
      <span>
        {label}
        {!compact && <small>Большая Дворянская → проспект Революции</small>}
      </span>
      <Icon name="chevron-right" />
    </a>
  );
}
