import logo from './ob-logo.png';

const external = { target: '_blank', rel: 'noopener noreferrer' };

export function SupportFooter({ compact = false }) {
  return (
    <footer
      className={compact ? 'supportFooter compactSupport' : 'supportFooter'}
      aria-label="При поддержке Общества.Будущее"
    >
      <a className="foot-support" href="https://xn----9sbbcmcea7ed5amrb4fk.xn--p1ai/" {...external}>
        <span>При поддержке</span>
        <img src={logo} alt="Общество.Будущее" width="177" height="35" loading="lazy" decoding="async" />
      </a>
      <div className="supportSocial">
        <a
          className="supportTelegram"
          href="https://t.me/Society_Future"
          title="Telegram · @Society_Future"
          aria-label="Telegram · @Society_Future"
          {...external}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 10.6 20.2 3c1.4-.55 2.2.2 1.9 1.8l-3 15.1c-.2 1.2-1 1.5-2 1l-5.7-4.2-2.8 2.7c-.4.4-.7.4-.8-.2l-.9-5.5L2 12.2c-1.1-.4-1.1-1.2 0-1.6Zm6.2 2.6.6 4.1.7-3 8.7-8c.3-.3.1-.4-.3-.2Z" />
          </svg>
          <span>Telegram</span>
        </a>
        <a
          className="supportVk"
          href="https://vk.com/ob.community"
          title="ВКонтакте · ob.community"
          aria-label="ВКонтакте · ob.community"
          {...external}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M1 5h4c.3 4.8 2.3 7 4.3 8V5h3.9v4.7C15.5 9.5 17.7 7.4 18.5 5h4c-.5 3.2-3 5.7-4.9 6.7 2 .8 5 3 6 7.3h-4.4c-.9-2.7-3.1-4.8-6-5.1V19C5.7 19 1.4 14 1 5Z" />
          </svg>
          <span>ВКонтакте</span>
        </a>
      </div>
    </footer>
  );
}

export function ProjectAuthor() {
  return (
    <div className="byline">
      <span>Автор проекта</span>
      <a href="https://denisbrudanin.ru/" {...external}>
        Денис Бруданин <span aria-hidden="true">↗</span>
      </a>
    </div>
  );
}
