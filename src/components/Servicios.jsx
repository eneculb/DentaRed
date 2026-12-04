const servicios = [
  {
    titulo: "Agenda online",
    descripcion:
      "Reserva tu hora en la clínica más cercana en menos de un minuto, desde el celular o el computador.",
  },
  {
    titulo: "Recordatorios",
    descripcion:
      "Te avisamos por correo 24 horas antes de tu cita para que no se te pase.",
  },
  {
    titulo: "Ficha clínica digital",
    descripcion:
      "Tu historial y tus radiografías en un solo lugar, cifrados y disponibles en las 12 clínicas.",
  },
];

export default function Servicios() {
  return (
    <section className="section" id="servicios">
      <div className="container">
        <h2 className="section__title">Servicios</h2>
        <ul className="cards">
          {servicios.map((servicio) => (
            <li className="card" key={servicio.titulo}>
              <h3 className="card__title">{servicio.titulo}</h3>
              <p>{servicio.descripcion}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
