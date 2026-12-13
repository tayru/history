import logo from './ob-logo.png';

export function SupportFooter() {
  return (
    <footer className="supportFooter">
      <a
        className="foot-support"
        href="https://xn----9sbbcmcea7ed5amrb4fk.xn--p1ai/"
        target="_blank"
        rel="noopener noreferrer"
      >
        <span>При поддержке</span>
        <img src={logo} alt="Общество.Будущее" width="177" height="35" loading="lazy" decoding="async" />
      </a>
    </footer>
  );
}
