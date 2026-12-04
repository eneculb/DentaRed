export default function Footer() {
  const version = import.meta.env.VITE_APP_VERSION ?? "local-dev";
  return (
    <footer className="footer">
      <div className="container">
        DentaRed · versión <span data-testid="version">{version}</span>
      </div>
    </footer>
  );
}
