import Banner from "./components/Banner.jsx";
import Header from "./components/Header.jsx";
import Hero from "./components/Hero.jsx";
import Servicios from "./components/Servicios.jsx";
import Contacto from "./components/Contacto.jsx";
import Footer from "./components/Footer.jsx";

export default function App() {
  return (
    <>
      <Banner />
      <Header />
      <main>
        <Hero />
        <Servicios />
        <Contacto />
      </main>
      <Footer />
    </>
  );
}
