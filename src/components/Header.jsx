export default function Header() {
  return (
    <header className="header">
      <div className="container header__inner">
        <a className="brand" href="#inicio" aria-label="DentaRed, inicio">
          <span className="brand__logo" aria-hidden="true">🦷</span>
          <span className="brand__name">DentaRed</span>
        </a>
        <nav aria-label="Principal">
          <ul className="nav">
            <li><a href="#servicios">Servicios</a></li>
            <li><a href="#contacto">Contacto</a></li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
