export default function Hero() {
  return (
    <section className="hero" id="inicio">
      <div className="container">
        <p className="hero__eyebrow">DentaRed · 12 clínicas dentales conectadas</p>
        <h1 className="hero__title">Tu hora al dentista en línea, tu ficha clínica segura</h1>
        <p className="hero__lead">
          Reserva, cambia o cancela tu hora en cualquiera de nuestras 12 clínicas, a cualquier hora.
          Tu ficha clínica y tus radiografías se guardan cifradas y solo las ve el equipo que te atiende.
        </p>
        <div className="hero__actions">
          <a className="button button--primary" href="#servicios">Ver servicios</a>
          <a className="button button--ghost" href="#contacto">Contáctanos</a>
        </div>
      </div>
    </section>
  );
}
